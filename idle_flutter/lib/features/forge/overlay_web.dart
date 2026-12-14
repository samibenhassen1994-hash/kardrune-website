import 'dart:convert';
import 'dart:js_interop';

import 'package:flutter/widgets.dart';
import 'package:web/web.dart' as web;

Widget? forgeOverlay(
  Map<String, dynamic> Function() data,
  ValueChanged<String> action,
) => _Panel(jsonEncode(data()), action);

class _Panel extends StatefulWidget {
  const _Panel(this.data, this.action);
  final String data;
  final ValueChanged<String> action;
  @override
  State<_Panel> createState() => _PanelState();
}

class _PanelState extends State<_Panel> {
  web.HTMLIFrameElement? frame;
  bool interactive = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // A native iframe can consume taps through a Flutter dialog or video.
    interactive = ModalRoute.isCurrentOf(context) ?? true;
    frame?.style.pointerEvents = interactive ? 'auto' : 'none';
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
  }

  @override
  void didUpdateWidget(_Panel old) {
    super.didUpdateWidget(old);
    if (widget.data != old.data) sync();
  }

  @override
  Widget build(BuildContext context) => HtmlElementView.fromTagName(
    tagName: 'iframe',
    onElementCreated: (e) {
      final f = frame = e as web.HTMLIFrameElement;
      f.style
        ..pointerEvents = interactive ? 'auto' : 'none'
        ..border = '0'
        ..width = '100%'
        ..height = '100%';
      f.src = Uri.parse(web.document.baseURI)
          .resolve('forge.html?v=2')
          .toString();
    },
  );
  @override
  void dispose() {
    web.window.removeEventListener('message', listener);
    super.dispose();
  }
}
