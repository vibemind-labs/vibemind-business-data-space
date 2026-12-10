import { describe, expect, it } from 'vitest';
import skill from './skill.js';

describe('Fähigkeit konzept: Übergabe an die Werkbank (Bestätigung in Sales)', () => {
  const abschnitt = skill.slice(skill.indexOf('## Handing over to the Werkbank'));

  it('hat den Abschnitt (Überschrift mit dem deutschen Namen)', () => {
    expect(skill).toContain('## Handing over to the Werkbank (Übergabe an die Werkbank)');
  });

  it('bereitet nur auf ausdrücklichen Wunsch vor und sagt, dass kein Auftrag entsteht', () => {
    expect(abschnitt).toMatch(/only when the user explicitly asks/i);
    expect(abschnitt).toMatch(/only PREPARED/);
    expect(abschnitt).toMatch(/It does not create an order/);
  });

  it('nennt das Werkzeug mit genau einem Parameter pfad und die zwei Antwortformen', () => {
    expect(abschnitt).toContain('rowboat-auftraege:video_auftrag_aus_konzept');
    expect(abschnitt).toMatch(/ONE parameter: the concept path in \`pfad\`/);
    expect(abschnitt).toContain('"status": "vorbereitet"');
    expect(abschnitt).toContain('"link"');
    expect(abschnitt).toContain('"vorgang"');
    expect(abschnitt).toContain('"fehler"');
  });

  it('nennt den Weg zum Werkzeug: MCP-Fähigkeit, Ausführungswerkzeug, Server, Werkzeug, Argument', () => {
    expect(abschnitt).toMatch(/NOT one of your attached tools/);
    expect(abschnitt).toContain('loadSkill');
    expect(abschnitt).toContain('mcp-integration');
    expect(abschnitt).toContain('executeMcpTool');
    expect(abschnitt).toContain('"serverName": "rowboat-auftraege"');
    expect(abschnitt).toContain('"toolName": "video_auftrag_aus_konzept"');
    expect(abschnitt).toContain('"arguments": { "pfad": "knowledge/Konzepte/<Name>.html" }');
    expect(abschnitt).toContain('listMcpTools');
    expect(abschnitt).toMatch(/not listed there, tell the user so[^.]*do not claim a handover/);
  });

  it('negativ: kein stand, keine Ja-Abfrage der App, kein Wiederholen', () => {
    expect(abschnitt).not.toMatch(/\bstand\b/);
    expect(abschnitt).not.toMatch(/asks the user for a yes/i);
    expect(abschnitt).not.toMatch(/the app (fills|asks)/i);
    expect(abschnitt).not.toMatch(/\b(retry it|try again|call it again|call again)\b/i);
    expect(abschnitt).toMatch(/never retry on your own/);
    expect(abschnitt).toMatch(/never try another way to reach the service/);
  });

  it('nach vorbereitet: Nutzer informieren, Bestätigung in Sales, Link, kein Auftrag behaupten', () => {
    expect(abschnitt).toMatch(/On \`vorbereitet\`, tell the user plainly/);
    expect(abschnitt).toContain('erst nach der Bestätigung');
    expect(abschnitt).toMatch(/confirm it on the Sales page/);
    expect(abschnitt).toMatch(/give the link/);
    expect(abschnitt).toMatch(/Do not say that an order exists/);
  });

  it('schreibt direkt nach dem Werkzeugaufruf nichts in video.auftrag', () => {
    expect(abschnitt).toMatch(/do not write anything into \`video\.auftrag\` at this point/);
    // die einzige Schreibanweisung hängt an der Nummer, die der Nutzer nennt
    expect(abschnitt).toMatch(/Only if the user later tells you the order number \(exactly 8 lowercase hex characters\) and asks you to/);
    expect(abschnitt).toContain('file-editText');
    expect(abschnitt).not.toMatch(/After success/i);
    expect(abschnitt).not.toMatch(/first tell the user the order number/);
  });

  it('fehler, Zeitüberschreitung, fehlendes Werkzeug: nichts behaupten, auf Sales verweisen', () => {
    expect(abschnitt).toMatch(/On \`fehler\`, show the user the sentence/);
    expect(abschnitt).toMatch(/not available, say so/);
    expect(abschnitt).toMatch(/times out[^.]*result is unknown/);
    expect(abschnitt).toMatch(/never claim a handover happened/);
  });

  it('unklare Antwort gilt als unbekannt: nichts behaupten, auf die Werkbank-Seite in Sales verweisen', () => {
    expect(abschnitt).toMatch(/neither \`\{ "status": "vorbereitet"[^}]*\}\` nor \`\{ "fehler" \}\`/);
    expect(abschnitt).toMatch(/without a usable link/);
    expect(abschnitt).toMatch(/say the result is unclear/);
    expect(abschnitt).toMatch(/do not claim a handover was prepared/);
    expect(abschnitt).toMatch(/look at the Werkbank page in Sales/);
  });

  it('ohne URL kein Link-Versprechen: Ort in Worten nennen', () => {
    expect(abschnitt).toMatch(/do not promise a link/);
    expect(abschnitt).toContain('Marketing → Werkbank, Abschnitt „Übergaben aus Rowboat"');
  });

  it('Bestätigen bleibt allein beim Nutzer: die Sales-Seite nie selbst öffnen', () => {
    expect(abschnitt).toMatch(/Never open the Sales page yourself to confirm a handover/);
    expect(abschnitt).toMatch(/no browser tool, no other route/);
    expect(abschnitt).toMatch(/confirming is the user's act alone/);
  });

  it('Datenschutz-Absatz: bis zur Entscheidung nicht vorbereiten', () => {
    expect(abschnitt).toMatch(/do not prepare a handover until the user has decided/);
    expect(abschnitt).not.toMatch(/do not hand over until/);
  });

  it('weist auf einen vorhandenen Auftrag hin, bevor erneut vorbereitet wird', () => {
    expect(abschnitt).toMatch(/already has an order[\s\S]*BEFORE preparing another handover/);
  });

  it('verbietet Namen, Kontaktdaten und Kundendetails, die der Nutzer nicht genannt hat, und stilles Ändern', () => {
    expect(abschnitt).toMatch(/Never WRITE names, contact data or customer details[^.]*unless the user gave them/);
    expect(abschnitt).toMatch(/ask before changing anything/);
    expect(abschnitt).not.toMatch(/remove any you find/);
  });

  it('Übergabe Schritt 1: prüfen beim Lesen ohne Befehl, das Werkzeug prüft selbst', () => {
    const schritt1 = abschnitt.slice(abschnitt.indexOf('\n1. '), abschnitt.indexOf('\n2. '));
    expect(schritt1).toContain('file-readText');
    expect(schritt1).toMatch(/without any command/);
    expect(schritt1).toMatch(/reads and checks the file itself/);
    expect(schritt1).toMatch(/\`fehler\` sentence/);
    expect(schritt1).not.toMatch(/^1\. Make sure the concept is a valid video concept/m);
  });

  it('beschreibt das Format von auftrag in den Grenzen', () => {
    expect(skill).not.toMatch(/always \`null\`/);
    expect(skill).toMatch(/\`auftrag\` is \`null\` or exactly 8 lowercase hex characters/);
  });
});

describe('Fähigkeit konzept: keine Shell-Befehle auf Konzepten (Freigabe hält den Lauf an)', () => {
  it('nennt die Regel ausdrücklich: nie executeCommand unter knowledge/Konzepte/, nur Datei-Werkzeuge', () => {
    expect(skill).toContain('Never use `executeCommand` on anything under `knowledge/Konzepte/`');
    expect(skill).toMatch(/not to read, not to check, not to clean up/);
    expect(skill).toMatch(/Use only \`file-readText\` and \`file-editText\`/);
    expect(skill).toMatch(/needs the user's approval every time and stops the run/);
  });

  it('verbietet Hilfsdateien wie tmp-Skripte für Konzepte', () => {
    expect(skill).toMatch(/Do not create helper files[^.]*\`tmp\/…\`/);
  });

  it('Prüfen nach einer Änderung: jede Zeile zu "valid JSON" verlangt file-readText, kein Skript', () => {
    const start = skill.indexOf('## Changing a concept');
    const ende = skill.indexOf('## Handing over to the Werkbank');
    expect(start).toBeGreaterThan(-1);
    expect(ende).toBeGreaterThan(start);
    const abschnitt = skill.slice(start, ende);
    const pruefZeilen = abschnitt.split('\n').filter((z) => /valid JSON/.test(z));
    expect(pruefZeilen.length).toBeGreaterThan(0);
    for (const zeile of pruefZeilen) {
      expect(zeile).toContain('file-readText');
      expect(zeile).toMatch(/no script|no command/i);
    }
    expect(skill).not.toContain('After an edit, check the data block is still valid JSON and the limits above still hold.');
  });

  it('Checkliste „Before you finish“ enthält: kein executeCommand auf Konzepte', () => {
    const liste = skill.slice(skill.indexOf('## Before you finish'));
    expect(liste).toMatch(/- \[ \] No \`executeCommand\` on concepts/);
  });
});
