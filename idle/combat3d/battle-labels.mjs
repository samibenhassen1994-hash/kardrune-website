const labels={
 en:['Settings','Sound on','Sound off','Quality','Auto','Very low','Low','Medium','High','Ready','Used','Queued','Dodge','Barrier','Crit','Entering','Victory','Defeat','Draw','Surrender','Select an ally, then an enemy','Close','Team skills','Health'],
 it:['Impostazioni','Audio attivo','Audio disattivato','Qualità','Auto','Minima','Bassa','Media','Alta','Pronta','Usata','In coda','Schivata','Barriera','Critico','Ingresso','Vittoria','Sconfitta','Pareggio','Arrenditi','Tocca un alleato e poi un nemico','Chiudi','Abilità della squadra','Vita'],
 es:['Ajustes','Sonido activado','Sonido desactivado','Calidad','Auto','Muy baja','Baja','Media','Alta','Lista','Usada','En cola','Esquiva','Barrera','Crítico','Entrada','Victoria','Derrota','Empate','Rendirse','Toca un aliado y luego un enemigo','Cerrar','Habilidades del equipo','Vida'],
 de:['Einstellungen','Ton an','Ton aus','Qualität','Auto','Sehr niedrig','Niedrig','Mittel','Hoch','Bereit','Genutzt','Geplant','Ausweichen','Barriere','Kritisch','Einzug','Sieg','Niederlage','Unentschieden','Aufgeben','Wähle einen Verbündeten und dann einen Gegner','Schließen','Teamfähigkeiten','Leben'],
 ja:['設定','音声オン','音声オフ','画質','自動','最低','低','中','高','発動可','使用済','待機中','回避','障壁','会心','入場','勝利','敗北','引き分け','降参','味方を選んでから敵をタップ','閉じる','チームスキル','体力'],
 ko:['설정','소리 켜짐','소리 꺼짐','그래픽 품질','자동','매우 낮음','낮음','보통','높음','준비','사용함','대기 중','회피','보호막','치명타','입장','승리','패배','무승부','항복','아군을 선택한 후 적을 누르세요','닫기','팀 스킬','체력'],
 zh:['设置','声音已开启','声音已关闭','画质','自动','极低','低','中','高','就绪','已使用','排队中','闪避','屏障','暴击','入场','胜利','失败','平局','投降','先点选队友，再点选敌人','关闭','队伍技能','生命值']
};
export function battleLabels(language){
 const values=labels[language]||labels.en;
 return Object.fromEntries('settings on off quality auto ultra low medium high ready used queued dodge barrier crit entering victory defeat draw surrender help close skills hp'.split(' ').map((key,i)=>[key,values[i]]));
}
