// Entrada opcional de Teclado MIDI via Web MIDI API (navigator.requestMIDIAccess).
// - Fallback silencioso se o navegador não oferecer suporte a Web MIDI.
// - Dispara notas ao vivo no motor de áudio e acumula notas simultâneas para captura de acordes na Grade.

export interface MidiDeviceInfo {
  id: string;
  name: string;
}

export interface MidiInputCallbacks {
  onNoteOn: (midi: number, velocity: number, activeNotes: number[]) => void;
  onNoteOff?: (midi: number, activeNotes: number[]) => void;
  onDevicesChange?: (devices: MidiDeviceInfo[]) => void;
  onStatus?: (message: string) => void;
}

export function isWebMidiSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
}

export class MidiKeyboardInput {
  private access: MIDIAccess | null = null;
  private active = new Set<number>();
  private cb: MidiInputCallbacks | null = null;
  private connected = false;

  get isConnected(): boolean {
    return this.connected;
  }

  async connect(callbacks: MidiInputCallbacks): Promise<{ ok: boolean; supported: boolean; devices: MidiDeviceInfo[]; message: string }> {
    this.disconnect();
    this.cb = callbacks;

    if (!isWebMidiSupported()) {
      const msg = 'Web MIDI não disponível neste navegador (Chrome/Edge desktop oferecem suporte).';
      callbacks.onStatus?.(msg);
      return { ok: false, supported: false, devices: [], message: msg };
    }

    try {
      const access = await navigator.requestMIDIAccess();
      this.access = access;
      this.connected = true;

      const bindInputs = () => {
        const devices: MidiDeviceInfo[] = [];
        access.inputs.forEach(port => {
          devices.push({ id: port.id, name: port.name || 'Teclado MIDI' });
          port.onmidimessage = ev => {
            if (!ev.data || ev.data.length < 3) return;
            const status = ev.data[0] & 0xf0;
            const note = ev.data[1];
            const vel = ev.data[2];
            if (status === 0x90 && vel > 0) {
              this.active.add(note);
              this.cb?.onNoteOn(note, Math.max(0.1, Math.min(1, vel / 127)), [...this.active].sort((a, b) => a - b));
            } else if (status === 0x80 || (status === 0x90 && vel === 0)) {
              this.active.delete(note);
              this.cb?.onNoteOff?.(note, [...this.active].sort((a, b) => a - b));
            }
          };
        });
        this.cb?.onDevicesChange?.(devices);
        const msg = devices.length
          ? `MIDI conectado: ${devices.map(d => d.name).join(', ')}`
          : 'MIDI pronto — conecte um teclado USB para tocar ou capturar acordes.';
        this.cb?.onStatus?.(msg);
        return devices;
      };

      const devices = bindInputs();
      access.onstatechange = () => { bindInputs(); };
      return { ok: true, supported: true, devices, message: devices.length ? `Conectado (${devices.length})` : 'Aguardando teclado MIDI USB' };
    } catch {
      const msg = 'Permissão de acesso MIDI recusada ou indisponível.';
      callbacks.onStatus?.(msg);
      return { ok: false, supported: true, devices: [], message: msg };
    }
  }

  disconnect(): void {
    this.connected = false;
    this.active.clear();
    if (this.access) {
      this.access.onstatechange = null;
      this.access.inputs.forEach(port => {
        port.onmidimessage = null;
      });
      this.access = null;
    }
    this.cb = null;
  }
}
