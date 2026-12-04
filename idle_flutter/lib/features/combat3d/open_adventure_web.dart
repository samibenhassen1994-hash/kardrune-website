import 'package:flutter/material.dart';
import 'package:web/web.dart' as web;
const bool adventureAvailable = true;
void openAdventure(BuildContext context, Map<String, String> card) {
  Navigator.of(context).push(MaterialPageRoute<void>(
    builder: (_) => _Adventure(card: card),
  ));
}
class _Adventure extends StatefulWidget {
  const _Adventure({required this.card});
  final Map<String, String> card;
  @override
  State<_Adventure> createState() => _AdventureState();
}
class _AdventureState extends State<_Adventure> {
  web.HTMLIFrameElement? _frame;
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Adventure · Preview')),
    body: HtmlElementView.fromTagName(
      tagName: 'iframe',
      onElementCreated: (element) {
        final frame = _frame = element as web.HTMLIFrameElement;
        frame.title = 'KardRune Adventure';
        frame.src = Uri.parse(web.document.baseURI)
            .resolve('combat3d/adventure.html')
            .replace(queryParameters: widget.card).toString();
        frame.style
          ..border = '0'
          ..width = '100%'
          ..height = '100%';
      },
    ),
  );
  @override
  void dispose() {
    _frame?.src = 'about:blank';
    _frame = null;
    super.dispose();
  }
}
