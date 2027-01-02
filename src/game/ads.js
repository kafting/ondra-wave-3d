import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  AdmobConsentStatus,
  BannerAdPluginEvents,
  BannerAdPosition,
  BannerAdSize,
  InterstitialAdPluginEvents,
  RewardAdPluginEvents
} from '@capacitor-community/admob';

export const ADMOB_APP_ID = 'ca-app-pub-1320209158800599~1797041519';

const AD_UNITS = {
  banner: 'ca-app-pub-1320209158800599/8251391343',
  interstitial: 'ca-app-pub-1320209158800599/7316273143',
  rewarded: 'ca-app-pub-1320209158800599/1078167858'
};

const INTERSTITIAL_COOLDOWN_MS = 90 * 1000;

class AdsService {
  constructor() {
    this.initialized = false;
    this.initializing = false;
    this.bannerVisible = false;
    this.interstitialReady = false;
    this.interstitialLoading = false;
    this.rewardedReady = false;
    this.rewardedLoading = false;
    this.showingFullscreen = false;
    this.lastInterstitialAt = 0;
  }

  _isNative() {
    try {
      return Capacitor.isNativePlatform();
    } catch {
      return false;
    }
  }

  async init() {
    if (this.initialized || this.initializing || !this._isNative()) return;
    this.initializing = true;

    try {
      // Request ATT on iOS 14+ first (never block game if user declines or dialog fails)
      try {
        await AdMob.requestTrackingAuthorization();
      } catch {}

      // UMP consent check (safe no-op if no GDPR/UMP form is configured)
      try {
        const consent = await AdMob.requestConsentInfo();
        if (consent?.isConsentFormAvailable && consent?.status === AdmobConsentStatus.REQUIRED) {
          await AdMob.showConsentForm();
        }
      } catch {}

      await AdMob.initialize({
        initializeForTesting: false
      });

      this._attachListeners();
      this.initialized = true;

      // Preload fullscreen formats and show adaptive bottom banner in background
      this.preloadInterstitial();
      this.preloadRewarded();
      this.showBanner();
    } catch {
      // Never crash or block gameplay if AdMob initialization fails (e.g. offline)
    } finally {
      this.initializing = false;
    }
  }

  _attachListeners() {
    try {
      AdMob.addListener(BannerAdPluginEvents.Loaded, () => {
        this.bannerVisible = true;
        document.body.classList.add('has-ad-banner');
      }).catch(() => {});

      AdMob.addListener(BannerAdPluginEvents.FailedToLoad, () => {
        this.bannerVisible = false;
        document.body.classList.remove('has-ad-banner');
      }).catch(() => {});

      AdMob.addListener(InterstitialAdPluginEvents.Loaded, () => {
        this.interstitialReady = true;
        this.interstitialLoading = false;
      }).catch(() => {});

      AdMob.addListener(InterstitialAdPluginEvents.FailedToLoad, () => {
        this.interstitialReady = false;
        this.interstitialLoading = false;
      }).catch(() => {});

      AdMob.addListener(RewardAdPluginEvents.Loaded, () => {
        this.rewardedReady = true;
        this.rewardedLoading = false;
      }).catch(() => {});

      AdMob.addListener(RewardAdPluginEvents.FailedToLoad, () => {
        this.rewardedReady = false;
        this.rewardedLoading = false;
      }).catch(() => {});
    } catch {}
  }

  async showBanner() {
    if (!this.initialized || !this._isNative()) return;
    try {
      await AdMob.showBanner({
        adId: AD_UNITS.banner,
        adSize: BannerAdSize.ADAPTIVE_BANNER,
        position: BannerAdPosition.BOTTOM_CENTER,
        margin: 0,
        isTesting: false
      });
    } catch {}
  }

  async preloadInterstitial() {
    if (!this.initialized || !this._isNative() || this.interstitialReady || this.interstitialLoading) return;
    this.interstitialLoading = true;
    try {
      await AdMob.prepareInterstitial({
        adId: AD_UNITS.interstitial,
        isTesting: false
      });
      this.interstitialReady = true;
    } catch {
      this.interstitialReady = false;
    } finally {
      this.interstitialLoading = false;
    }
  }

  async preloadRewarded() {
    if (!this.initialized || !this._isNative() || this.rewardedReady || this.rewardedLoading) return;
    this.rewardedLoading = true;
    try {
      await AdMob.prepareRewardVideoAd({
        adId: AD_UNITS.rewarded,
        isTesting: false
      });
      this.rewardedReady = true;
    } catch {
      this.rewardedReady = false;
    } finally {
      this.rewardedLoading = false;
    }
  }

  isRewardedReady() {
    return this._isNative() && this.initialized && this.rewardedReady;
  }

  async maybeShowInterstitial(audio) {
    if (!this.initialized || !this._isNative() || this.showingFullscreen) return false;
    const now = Date.now();
    if (!this.interstitialReady || now - this.lastInterstitialAt < INTERSTITIAL_COOLDOWN_MS) {
      if (!this.interstitialReady) this.preloadInterstitial();
      return false;
    }

    this.showingFullscreen = true;
    this.interstitialReady = false;
    const prevPaused = audio?.paused ?? false;
    try {
      audio?.setPaused?.(true);
      await AdMob.showInterstitial();
      this.lastInterstitialAt = Date.now();
      return true;
    } catch {
      return false;
    } finally {
      this.showingFullscreen = false;
      if (!prevPaused) audio?.setPaused?.(false);
      this.preloadInterstitial();
    }
  }

  async showRewardedContinue(audio) {
    if (!this.isRewardedReady() || this.showingFullscreen) return false;

    this.showingFullscreen = true;
    this.rewardedReady = false;
    const prevPaused = audio?.paused ?? false;
    try {
      audio?.setPaused?.(true);
      const reward = await AdMob.showRewardVideoAd();
      return Boolean(reward && (reward.amount ?? 1) > 0);
    } catch {
      return false;
    } finally {
      this.showingFullscreen = false;
      if (!prevPaused) audio?.setPaused?.(false);
      this.preloadRewarded();
    }
  }
}

export const ads = new AdsService();
