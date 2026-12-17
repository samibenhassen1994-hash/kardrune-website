import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';

import '../features/profile/cloud_account_controller.dart';
import 'api_client.dart';

class FirebaseWebConfig {
  const FirebaseWebConfig({
    required this.enabled,
    this.projectId,
    this.apiKey,
    this.authDomain,
    this.appId,
  });
  final bool enabled;
  final String? projectId, apiKey, authDomain, appId;
  factory FirebaseWebConfig.fromApi(Map<String, dynamic> value) {
    final raw = value['firebase'];
    if (value['enabled'] != true || raw is! Map) {
      return const FirebaseWebConfig(enabled: false);
    }
    final project = raw['projectId'],
        key = raw['apiKey'],
        domain = raw['authDomain'];
    if (project is! String ||
        project.isEmpty ||
        key is! String ||
        key.isEmpty ||
        domain is! String ||
        domain.isEmpty) {
      return const FirebaseWebConfig(enabled: false);
    }
    return FirebaseWebConfig(
      enabled: true,
      projectId: project,
      apiKey: key,
      authDomain: domain,
      appId: raw['appId'] is String ? raw['appId'] as String : null,
    );
  }
}

class FirebaseAuthService implements CloudAuthPort, GuestAuthPort {
  FirebaseAuthService(this.auth);
  final FirebaseAuth auth;
  User? get currentUser => auth.currentUser;
  Stream<User?> get changes => auth.authStateChanges();
  @override
  CloudIdentity? get currentIdentity => _identity(auth.currentUser);
  @override
  Stream<CloudIdentity?> get accountChanges =>
      auth.userChanges().map(_identity);
  static CloudIdentity? _identity(User? user) => user == null
      ? null
      : CloudIdentity(
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
          isAnonymous: user.isAnonymous,
        );
  @override
  Future<String> idToken() async {
    final token = await auth.currentUser?.getIdToken();
    if (token == null || token.isEmpty) {
      throw const ApiFailure(401, 'Sign in first');
    }
    return token;
  }

  @override
  Future<void> startGuestSession() async {
    if (auth.currentUser == null) await auth.signInAnonymously();
  }

  Future<UserCredential> signInWithGoogle() {
    final guest = auth.currentUser;
    final provider = GoogleAuthProvider();
    return guest != null && guest.isAnonymous
        ? guest.linkWithPopup(provider)
        : auth.signInWithPopup(provider);
  }
  Future<UserCredential> signInWithEmail(String email, String password) {
    if (auth.currentUser?.isAnonymous == true) {
      throw StateError('Link the guest before switching accounts');
    }
    return auth.signInWithEmailAndPassword(email: email, password: password);
  }
  Future<UserCredential> registerWithEmail(String email, String password) {
    final guest = auth.currentUser;
    return guest != null && guest.isAnonymous
        ? guest.linkWithCredential(EmailAuthProvider.credential(email: email, password: password))
        : auth.createUserWithEmailAndPassword(email: email, password: password);
  }
  Future<void> signOut() => auth.signOut();
  @override
  Future<void> signInGoogle() async {
    await signInWithGoogle();
  }

  @override
  Future<void> signInEmail(
    String email,
    String password, {
    required bool register,
  }) async {
    if (register) {
      await registerWithEmail(email, password);
    } else {
      await signInWithEmail(email, password);
    }
  }

  @override
  Future<void> signOutAccount() => signOut();
  @override
  Future<void> sendPasswordReset(String email) =>
      auth.sendPasswordResetEmail(email: email);

  static Future<FirebaseAuthService?> initialize(ApiClient client) async {
    final config = FirebaseWebConfig.fromApi(
      await client.getPublic('/api/config'),
    );
    if (!config.enabled) return null;
    final existing = Firebase.apps.where(
      (item) => item.name == 'idle-kardrune-cloud',
    );
    final app = existing.isNotEmpty
        ? existing.first
        : await Firebase.initializeApp(
            name: 'idle-kardrune-cloud',
            options: FirebaseOptions(
              apiKey: config.apiKey!,
              appId: config.appId ?? 'idle-kardrune-web',
              messagingSenderId: '',
              projectId: config.projectId!,
              authDomain: config.authDomain,
            ),
          );
    final auth = FirebaseAuth.instanceFor(app: app);
    await auth.setPersistence(Persistence.LOCAL);
    // currentUser can be null before the browser finishes reading persistence.
    // The first auth-state event is the SDK's initialized account state.
    await auth.authStateChanges().first.timeout(const Duration(seconds: 12));
    return FirebaseAuthService(auth);
  }
}
