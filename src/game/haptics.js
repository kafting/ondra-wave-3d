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
    if (cap?.impact) { cap.impact({ style: 'LIGHT' }).catch(() => {}); return; }
    if (typeof navigator !== 'undefined' && navigator.vibrate) { try { navigator.vibrate(10); } catch {} }
  }

  medium() {
    if (!this.enabled) return;
    const cap = this._cap();
    if (cap?.impact) { cap.impact({ style: 'MEDIUM' }).catch(() => {}); return; }
    if (typeof navigator !== 'undefined' && navigator.vibrate) { try { navigator.vibrate(18); } catch {} }
  }

  heavy() {
    if (!this.enabled) return;
    const cap = this._cap();
    if (cap?.impact) { cap.impact({ style: 'HEAVY' }).catch(() => {}); return; }
    if (typeof navigator !== 'undefined' && navigator.vibrate) { try { navigator.vibrate(32); } catch {} }
  }

  success() {
    if (!this.enabled) return;
    const cap = this._cap();
    if (cap?.notification) { cap.notification({ type: 'SUCCESS' }).catch(() => {}); return; }
    if (typeof navigator !== 'undefined' && navigator.vibrate) { try { navigator.vibrate([16, 36, 28]); } catch {} }
  }
}

export const haptics = new HapticsService();
