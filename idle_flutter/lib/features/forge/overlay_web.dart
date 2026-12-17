import 'dart:convert';
import 'dart:js_interop';

import 'package:flutter/widgets.dart';

import '../../tutorial/tutorial_controller.dart';

import 'package:web/web.dart' as web;

Widget? forgeOverlay(
  Map<String, dynamic> Function() data,
  ValueChanged<String> action,
  GuildTutorialController? tutorial,
) => _Panel(jsonEncode(data()), action, tutorial);

class _Panel extends StatefulWidget {
  const _Panel(this.data, this.action, this.tutorial);
  final String data;
  final ValueChanged<String> action;
  final GuildTutorialController? tutorial;
  @override
  State<_Panel> createState() => _PanelState();
}

class _PanelState extends State<_Panel> {
  web.HTMLIFrameElement? frame;
  bool interactive = false;
  bool _routeCurrent = false;
  late final Rect? Function(String) _bounds = _measureForgeTarget;
  static const _targets = {
    'forge.title': '.forge-title',
    'forge.carousel': '.roster-cards',
    'forge.tabs': '.upgrade-tabs',
    'forge.atk': '[data-action="select-upgrade-1"]',
    'forge.crit': '[data-action="select-upgrade-2"]',
    'forge.skill': '[data-action="select-upgrade-3"]',
    'forge.keys': '.key-list',
    'forge.rate': '.chance',
    'forge.cost': '.enhance-button .cost',
    'forge.stage': '[data-slot="character-subtitle"]',
    'forge.cap': '.enhancement .status',
    'forge.hero': '.selected-panel',
  };

  Rect? _measureForgeTarget(String id) {
    final selector = _targets[id];
    final f = frame;
    final box = context.findRenderObject();
    if (selector == null ||
        f == null ||
        box is! RenderBox ||
        !box.attached ||
        !box.hasSize) {
      return null;
    }
    // The Forge is served from this app's origin. No coordinates or commands
    // are accepted from unrelated window messages.
    final node = f.contentDocument?.querySelector(selector);
    if (node == null || f.clientWidth < 1 || f.clientHeight < 1) return null;
    var bounds = node.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return null;
    if (bounds.top < 0 || bounds.bottom > f.clientHeight) {
      node.scrollIntoView(
        web.ScrollIntoViewOptions(block: 'center', behavior: 'instant'),
      );
      bounds = node.getBoundingClientRect();
    }
    final local = Rect.fromLTRB(
      bounds.left * box.size.width / f.clientWidth,
      bounds.top * box.size.height / f.clientHeight,
      bounds.right * box.size.width / f.clientWidth,
      bounds.bottom * box.size.height / f.clientHeight,
    ).intersect(Offset.zero & box.size);
    return local.isEmpty
        ? null
        : Rect.fromPoints(
            box.localToGlobal(local.topLeft),
            box.localToGlobal(local.bottomRight),
          );
  }

  void _syncInteractivity() {
    final next = _routeCurrent && widget.tutorial?.active != true;
    if (interactive == next) return;
    interactive = next;
    _configureFrame();
  }

  void _configureFrame() {
    final f = frame;
    if (f == null) return;
    f.style.pointerEvents = interactive ? 'auto' : 'none';
    f.inert = !interactive;
  }

  void _listen(GuildTutorialController? guide) {
    if (guide == null) return;
    guide.targets.forgeBounds = _bounds;
    guide.addListener(_syncInteractivity);
  }

  void _unlisten(GuildTutorialController? guide) {
    if (guide == null) return;
    if (identical(guide.targets.forgeBounds, _bounds)) {
      guide.targets.forgeBounds = null;
    }
    guide.removeListener(_syncInteractivity);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _routeCurrent = ModalRoute.isCurrentOf(context) ?? true;
    _syncInteractivity();
  }

  void sync() => frame?.contentWindow?.postMessage(
    widget.data.toJS,
    web.window.location.origin.toJS,
  );
  late final listener = ((web.Event raw) {
    final e = raw as web.MessageEvent;
    if (!mounted ||
        frame == null ||
        e.origin != web.window.location.origin ||
        e.source != frame!.contentWindow) {
      return;
    }
    final msg = e.data.dartify();
    if (msg == 'ready') {
      sync();
      return;
    }
    if (msg is String && interactive) {
      widget.action(msg);
    }
  }).toJS;
  @override
  void initState() {
    super.initState();
    web.window.addEventListener('message', listener);
    _listen(widget.tutorial);
  }

  @override
  void didUpdateWidget(_Panel old) {
    super.didUpdateWidget(old);
    if (old.tutorial != widget.tutorial) {
      _unlisten(old.tutorial);
      _listen(widget.tutorial);
      _syncInteractivity();
    }
    if (widget.data != old.data) sync();
  }

  @override
  Widget build(BuildContext context) => HtmlElementView.fromTagName(
    key: const Key('forge-live-frame'),
    tagName: 'iframe',
    onElementCreated: (e) {
      final f = frame = e as web.HTMLIFrameElement;
      _configureFrame();
      f.style
        ..border = '0'
        ..width = '100%'
        ..height = '100%';
      f.src = Uri.parse(web.document.baseURI)
          .resolve('forge.html?v=3')
          .toString();
    },
  );
  @override
  void dispose() {
    _unlisten(widget.tutorial);
    web.window.removeEventListener('message', listener);
    super.dispose();
  }
}
