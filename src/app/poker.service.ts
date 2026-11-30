import { Injectable, computed, effect, signal } from '@angular/core';
import { DEFAULT_ROOM, SUPABASE_KEY, SUPABASE_URL, cardValue } from './config';

/**
 * Zustand einer Schätzrunde. Jeder Client speichert seine Sicht davon in
 * seinem Eintrag. Gewinner ist immer die "neueste" Runde (höchste
 * Rundennummer, bei Gleichstand der jüngste Zeitstempel). So braucht es keine
 * Server-Logik, und wer später dazukommt, übernimmt automatisch den Stand.
 */
export interface RoundState {
  n: number;
  revealed: boolean;
  topic: string;
  at: number;
}

/** Was jeder Client von sich in der Tabelle poker_members speichert. */
interface MemberState {
  id: string;
  name: string;
  spectator: boolean;
  voted: boolean;
  /** Wird erst nach dem Aufdecken veröffentlicht. */
  vote: string | null;
  round: RoundState;
}

/** Zeile aus der Tabelle (updated_at setzt der Server). */
interface MemberRow extends MemberState {
  room: string;
  updated_at: string;
}

export interface Participant {
  id: string;
  name: string;
  spectator: boolean;
  voted: boolean;
  vote: string | null;
  isMe: boolean;
}

export type ConnectionStatus = 'offline' | 'connecting' | 'online' | 'error';

const NAME_KEY = 'rpp.name';
const SPECTATOR_KEY = 'rpp.spectator';

/** Wie oft abgefragt wird (sichtbarer Tab). */
const POLL_MS = 1000;
/** Spätestens so oft schreibt jeder Client seinen Eintrag neu ("ich bin noch da"). */
const HEARTBEAT_MS = 8000;
/** Ohne Lebenszeichen seit so langer Zeit gilt jemand als gegangen. */
const STALE_MS = 25000;

const REST = `${SUPABASE_URL}/rest/v1/poker_members`;
const HEADERS = {
  apikey: SUPABASE_KEY,
  Authorization: `Bearer ${SUPABASE_KEY}`,
  'Content-Type': 'application/json',
};

function newerRound(a: RoundState, b: RoundState): RoundState {
  if (a.n !== b.n) return a.n > b.n ? a : b;
  return a.at >= b.at ? a : b;
}

function sameRound(a: RoundState, b: RoundState): boolean {
  return a.n === b.n && a.revealed === b.revealed && a.topic === b.topic && a.at === b.at;
}

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* privater Modus o. Ä. – dann merken wir uns eben nichts */
  }
}

@Injectable({ providedIn: 'root' })
export class PokerService {
  /** Eine ID pro Browser-Tab, damit zwei Tabs zwei Teilnehmer sind. */
  private readonly myId = crypto.randomUUID();
  private active = false;
  private loopTimer: ReturnType<typeof setTimeout> | undefined;
  private ticking = false;
  private dirty = true;
  private lastWrite = 0;
  private lastSent = '';
  /** Serverzeit unseres letzten Schreibens – Bezugspunkt für "wer ist online". */
  private myServerTime = 0;

  readonly room = signal(DEFAULT_ROOM);
  readonly status = signal<ConnectionStatus>('offline');
  readonly name = signal<string>(safeGet(NAME_KEY) ?? '');
  readonly spectator = signal<boolean>(safeGet(SPECTATOR_KEY) === '1');
  readonly myVote = signal<string | null>(null);
  readonly round = signal<RoundState>({ n: 0, revealed: false, topic: '', at: 0 });
  /** Zuletzt gelesene Einträge der anderen (nur die "frischen"). */
  private readonly others = signal<MemberState[]>([]);

  readonly joined = computed(() => this.status() !== 'offline');

  /** Erst nach einigen Sekunden ohne Verbindung warnen – kurze Aussetzer heilen sich selbst. */
  readonly showConnectionWarning = signal(false);
  private warningTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    effect(() => {
      const bad = this.status() === 'error' || this.status() === 'connecting';
      if (!bad) {
        clearTimeout(this.warningTimer);
        this.warningTimer = undefined;
        this.showConnectionWarning.set(false);
      } else if (!this.warningTimer) {
        this.warningTimer = setTimeout(() => this.showConnectionWarning.set(true), 5000);
      }
    });
    // Beim Schließen des Tabs den eigenen Eintrag entfernen.
    addEventListener('pagehide', () => this.removeMe(true));
  }

  readonly participants = computed<Participant[]>(() => {
    const me: Participant = {
      id: this.myId,
      name: this.name(),
      spectator: this.spectator(),
      voted: this.myVote() !== null,
      vote: this.myVote(),
      isMe: true,
    };
    const n = this.round().n;
    const others = this.others().map<Participant>((p) => {
      // Einträge aus einer älteren Runde gelten als "noch nicht gewählt".
      const current = p.round.n === n;
      return {
        id: p.id,
        name: p.name,
        spectator: p.spectator,
        voted: current && p.voted,
        vote: current ? p.vote : null,
        isMe: false,
      };
    });
    return [me, ...others].sort((a, b) =>
      a.spectator !== b.spectator ? (a.spectator ? 1 : -1) : a.name.localeCompare(b.name, 'de'),
    );
  });

  readonly voters = computed(() => this.participants().filter((p) => !p.spectator));
  readonly votedCount = computed(() => this.voters().filter((p) => p.voted).length);

  /** Auswertung – nur sinnvoll, wenn aufgedeckt. */
  readonly result = computed(() => {
    const votes = this.voters()
      .map((p) => p.vote)
      .filter((v): v is string => v !== null);
    const numbers = votes.map(cardValue).filter((v): v is number => v !== null);
    const distribution = new Map<string, number>();
    for (const v of votes) distribution.set(v, (distribution.get(v) ?? 0) + 1);
    const avg = numbers.length ? numbers.reduce((s, n) => s + n, 0) / numbers.length : null;
    const min = numbers.length ? Math.min(...numbers) : null;
    const max = numbers.length ? Math.max(...numbers) : null;
    const consensus = votes.length >= 2 && distribution.size === 1 && numbers.length === votes.length;
    return {
      count: votes.length,
      avg,
      min,
      max,
      consensus,
      distribution: [...distribution.entries()].sort(
        (a, b) => b[1] - a[1] || (cardValue(a[0]) ?? 999) - (cardValue(b[0]) ?? 999),
      ),
    };
  });

  /** Raum aus der URL lesen: …/#/mein-raum */
  readRoomFromUrl(): void {
    const raw = decodeURIComponent(location.hash.replace(/^#\/?/, '')).trim();
    const clean = raw.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
    this.room.set(clean || DEFAULT_ROOM);
  }

  async join(name: string, spectator: boolean): Promise<void> {
    const trimmed = name.trim().slice(0, 30);
    if (!trimmed) return;
    this.name.set(trimmed);
    this.spectator.set(spectator);
    safeSet(NAME_KEY, trimmed);
    safeSet(SPECTATOR_KEY, spectator ? '1' : '0');
    if (spectator) this.myVote.set(null);

    if (this.active) {
      this.publish();
      return;
    }
    this.active = true;
    this.status.set('connecting');
    this.dirty = true;
    this.lastSent = '';
    void this.tick();
  }

  async leave(): Promise<void> {
    this.active = false;
    clearTimeout(this.loopTimer);
    this.others.set([]);
    this.myVote.set(null);
    this.status.set('offline');
    await this.removeMe(false);
  }

  vote(card: string): void {
    if (this.spectator() || this.round().revealed) return;
    this.myVote.set(this.myVote() === card ? null : card);
    this.publish();
  }

  reveal(): void {
    const r = this.round();
    if (r.revealed) return;
    this.round.set({ ...r, revealed: true, at: Date.now() });
    this.publish();
  }

  newRound(): void {
    const r = this.round();
    this.myVote.set(null);
    this.round.set({ n: r.n + 1, revealed: false, topic: '', at: Date.now() });
    this.publish();
  }

  setTopic(topic: string): void {
    const t = topic.slice(0, 120);
    const r = this.round();
    if (t === r.topic) return;
    this.round.set({ ...r, topic: t, at: Date.now() });
    this.publish();
  }

  /** Tab wieder sichtbar / Netz wieder da: sofort abfragen. */
  wakeUp(): void {
    if (this.active) void this.tick();
  }

  /** Eigene Änderung so schnell wie möglich schreiben. */
  private publish(): void {
    this.dirty = true;
    if (this.active) void this.tick();
  }

  private myState(): MemberState & { room: string } {
    const round = this.round();
    return {
      room: this.room(),
      id: this.myId,
      name: this.name(),
      spectator: this.spectator(),
      voted: this.myVote() !== null,
      // Die eigene Karte wird erst nach dem Aufdecken gespeichert.
      vote: round.revealed ? this.myVote() : null,
      round,
    };
  }

  /** Ein Durchlauf: ggf. eigenen Eintrag schreiben, dann alle Einträge des Raums lesen. */
  private async tick(): Promise<void> {
    if (!this.active) return;
    if (this.ticking) {
      return; // läuft gerade; publish() setzt dirty, der nächste Durchlauf schreibt
    }
    this.ticking = true;
    clearTimeout(this.loopTimer);
    let ok = true;
    try {
      // Mehrfach schreiben, falls sich während des Lesens etwas geändert hat
      for (let i = 0; i < 3; i++) {
        const state = this.myState();
        const json = JSON.stringify(state);
        const due = Date.now() - this.lastWrite > HEARTBEAT_MS;
        if (this.dirty || due || json !== this.lastSent) {
          this.dirty = false;
          await this.write(state);
          this.lastSent = json;
          this.lastWrite = Date.now();
        }
        await this.read();
        if (!this.dirty && JSON.stringify(this.myState()) === this.lastSent) break;
      }
      this.status.set('online');
    } catch (e) {
      ok = false;
      console.warn('[poker] Verbindung fehlgeschlagen', e);
      if (this.active) this.status.set('error');
    } finally {
      this.ticking = false;
    }
    if (!this.active) return;
    const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
    const delay = !ok ? 3000 : hidden ? 4000 : POLL_MS;
    this.loopTimer = setTimeout(() => void this.tick(), this.dirty ? 0 : delay);
  }

  private async write(state: MemberState & { room: string }): Promise<void> {
    const res = await fetch(`${REST}?on_conflict=room,id`, {
      method: 'POST',
      headers: { ...HEADERS, Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify(state),
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`Schreiben: HTTP ${res.status}`);
    const [row] = (await res.json()) as MemberRow[];
    if (row) this.myServerTime = Date.parse(row.updated_at);
  }

  private async read(): Promise<void> {
    const room = encodeURIComponent(this.room());
    const res = await fetch(`${REST}?room=eq.${room}&select=*`, { headers: HEADERS, cache: 'no-store' });
    if (!res.ok) throw new Error(`Lesen: HTTP ${res.status}`);
    const rows = (await res.json()) as MemberRow[];
    // "Online" = Lebenszeichen höchstens STALE_MS vor unserem eigenen letzten Schreiben
    // (beides Serverzeit – unabhängig davon, ob die Uhr des Rechners stimmt).
    const fresh = rows.filter(
      (r) => r.id !== this.myId && r.round && this.myServerTime - Date.parse(r.updated_at) < STALE_MS,
    );
    this.others.set(fresh);

    let best = this.round();
    for (const r of fresh) best = newerRound(best, r.round);
    const mine = this.round();
    if (!sameRound(best, mine)) {
      if (best.n > mine.n) this.myVote.set(null);
      this.round.set(best);
    }
  }

  private async removeMe(onUnload: boolean): Promise<void> {
    if (onUnload && !this.active) return;
    const room = encodeURIComponent(this.room());
    try {
      await fetch(`${REST}?room=eq.${room}&id=eq.${this.myId}`, {
        method: 'DELETE',
        headers: HEADERS,
        keepalive: true,
      });
    } catch {
      /* egal – der Eintrag veraltet ohnehin nach 25 s */
    }
  }
}
