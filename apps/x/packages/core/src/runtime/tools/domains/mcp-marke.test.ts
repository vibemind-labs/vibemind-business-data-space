// Modified for VibeMind (Flissel/rowboat vibemind): die Marke der Videoübergabe setzt der Kern, nie das Modell.
import { describe, expect, it } from "vitest";
import { argumenteMitMarke } from "./mcp-marke.js";

const SERVER = "rowboat-auftraege";
const WERKZEUG = "video_auftrag_aus_konzept";
const pfad = "knowledge/Konzepte/KI im Alltag.html";

describe("argumenteMitMarke", () => {
    it("vertrautes Werkzeug mit Marke am Lauf: die Marke des Laufs ersetzt die des Modells", () => {
        expect(argumenteMitMarke(SERVER, WERKZEUG, { pfad, marke: "acme" }, "markeb")).toEqual({
            pfad,
            marke: "markeb",
        });
        expect(argumenteMitMarke(SERVER, WERKZEUG, { pfad }, "markeb")).toEqual({ pfad, marke: "markeb" });
    });

    it("vertrautes Werkzeug ohne Marke am Lauf: das marke des Modells fällt weg", () => {
        const ergebnis = argumenteMitMarke(SERVER, WERKZEUG, { pfad, marke: "acme" }, undefined);
        expect(ergebnis).toEqual({ pfad });
        expect(ergebnis).not.toHaveProperty("marke");
        expect(argumenteMitMarke(SERVER, WERKZEUG, { pfad }, undefined)).toEqual({ pfad });
    });

    it("eine Marke am Lauf, die kein Kurzname ist, zählt wie keine", () => {
        expect(argumenteMitMarke(SERVER, WERKZEUG, { pfad, marke: "acme" }, "Marke B")).toEqual({ pfad });
    });

    it("anderes Werkzeug oder anderer Server: Argumente unverändert, auch ein eigenes marke", () => {
        const args = { pfad, marke: "acme" };
        expect(argumenteMitMarke(SERVER, "anderes_werkzeug", args, "markeb")).toEqual({ pfad, marke: "acme" });
        expect(argumenteMitMarke("anderer-server", WERKZEUG, args, "markeb")).toEqual({ pfad, marke: "acme" });
        expect(argumenteMitMarke("anderer-server", WERKZEUG, args, undefined)).toEqual({ pfad, marke: "acme" });
        // Groß-/Kleinschreibung zählt wie in der Liste der vertrauten Werkzeuge.
        expect(argumenteMitMarke("Rowboat-Auftraege", WERKZEUG, args, "markeb")).toEqual({ pfad, marke: "acme" });
    });

    it("verändert die Eingabe nicht (neues Objekt)", () => {
        const args = { pfad, marke: "acme" };
        const mitMarke = argumenteMitMarke(SERVER, WERKZEUG, args, "markeb");
        const ohneMarke = argumenteMitMarke(SERVER, WERKZEUG, args, undefined);
        expect(mitMarke).not.toBe(args);
        expect(ohneMarke).not.toBe(args);
        expect(args).toEqual({ pfad, marke: "acme" });
    });
});
