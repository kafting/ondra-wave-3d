class HapticsService {
  constructor() {
    this.enabled = true;
  }

  setEnabled(enabled) {
    this.enabled = Boolean(enabled);
  }

  _cap() {
    return window.Capacitor?.Plugins?.Haptics || null;
  }

  light() {
    if (!this.enabled) return;
    const cap = this._cap();
    if (cap?.impact) { try { Promise.resolve(cap.impact({ style: 'LIGHT' })).catch(() => {}); } catch {} return; }
    if (typeof navigator !== 'undefined' && navigator.vibrate) { try { navigator.vibrate(10); } catch {} }
  }

  medium() {
    if (!this.enabled) return;
    const cap = this._cap();
    if (cap?.impact) { try { Promise.resolve(cap.impact({ style: 'MEDIUM' })).catch(() => {}); } catch {} return; }
    if (typeof navigator !== 'undefined' && navigator.vibrate) { try { navigator.vibrate(18); } catch {} }
  }

  heavy() {
    if (!this.enabled) return;
    const cap = this._cap();
    if (cap?.impact) { try { Promise.resolve(cap.impact({ style: 'HEAVY' })).catch(() => {}); } catch {} return; }
    if (typeof navigator !== 'undefined' && navigator.vibrate) { try { navigator.vibrate(32); } catch {} }
  }

  success() {
    if (!this.enabled) return;
    const cap = this._cap();
    if (cap?.notification) { try { Promise.resolve(cap.notification({ type: 'SUCCESS' })).catch(() => {}); } catch {} return; }
    if (typeof navigator !== 'undefined' && navigator.vibrate) { try { navigator.vibrate([16, 36, 28]); } catch {} }
  }
}

export const haptics = new HapticsService();
