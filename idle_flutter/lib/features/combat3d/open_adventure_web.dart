import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:web/web.dart' as web;
import '../../services/live_pvp_socket.dart';
import 'adventure_draft.dart';
const bool adventureAvailable = true;
void openAdventure(BuildContext context, List<PvpCard> cards) {
  Navigator.of(context).push(MaterialPageRoute<void>(
    builder: (_) => AdventureDraft(cards: cards, battle: (team) => _Adventure(team: team)),
  ));
}
class _Adventure extends StatefulWidget {
  const _Adventure({required this.team});
  final List<PvpCard> team;
  @override
  State<_Adventure> createState() => _AdventureState();
}
class _AdventureState extends State<_Adventure> {
  web.HTMLIFrameElement? _frame;
  @override
  Widget build(BuildContext context) => HtmlElementView.fromTagName(
    tagName: 'iframe',
    onElementCreated: (element) {
      final frame = _frame = element as web.HTMLIFrameElement;
      frame.title = 'KardRune Adventure 3 vs 3';
      final cards = widget.team.map((c) => {'id':c.id,'hero':c.hero,'stage':c.stage,'attack':c.attack,'crit':c.crit,'skillId':c.skillId}).toList();
      final base = Uri.parse(web.document.baseURI).resolve('combat3d/adventure.html?mode=adventure&embedded=1&v=2');
      frame.src = '$base#${Uri.encodeComponent(jsonEncode(cards))}';
      frame.style..border='0'..width='100%'..height='100%';
    },
  );
  @override
  void dispose() {
    _frame?.src = 'about:blank';
    _frame = null;
    super.dispose();
  }
}
