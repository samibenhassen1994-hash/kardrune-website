mergeInto(LibraryManager.library,{
 KRReady:function(){window.dispatchEvent(new CustomEvent('kr-unity-ready'));},
 KRFrame:function(dt){var now=performance.now();var elapsed=window.krLastUnityFrame?now-window.krLastUnityFrame:0;window.krLastUnityFrame=now;if(window.krUnityFrame)window.krUnityFrame({dt:elapsed,wasmCapacityBytes:HEAP8.length});},
 KRError:function(message){window.dispatchEvent(new CustomEvent('kr-unity-error',{detail:UTF8ToString(message)}));}
});
