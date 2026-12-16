import 'package:flutter/material.dart';
import 'package:web/web.dart' as web;

Widget arenaLogo() => HtmlElementView.fromTagName(
  tagName: 'img',
  onElementCreated: (element) {
    final image = element as web.HTMLImageElement;
    image.style
      ..pointerEvents = 'none'
      ..objectFit = 'contain'
      ..width = '100%'
      ..height = '100%';
    image.alt = 'KardRune Arena';
    image.src = Uri.parse(web.document.baseURI).resolve('kardrune-arena-fiamme.webp').toString();
  },
);
