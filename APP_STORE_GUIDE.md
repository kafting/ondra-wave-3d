# Ondra 3D — App Store (iOS) Yayınlama Rehberi / Submission Guide

## Türkçe

### 1. Derleme ve Capacitor Kurulumu
```bash
npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/ios @capacitor/haptics
npx cap add ios
npx cap sync ios
npx cap open ios
```

### 2. Xcode & Info.plist Ayarları (Dikey Kilit)
1. Xcode'da **Signing & Capabilities** bölümünden Apple Developer hesabınızı ve `com.ondra.wave3d` Bundle Identifier değerini ayarlayın.
2. **Deployment Info** altında yalnızca **Portrait** yönünü açık bırakın.
3. `ios/App/App/Info.plist` içinde `UIStatusBarHidden = true` ve `UIViewControllerBasedStatusBarAppearance = false` ekleyin.
4. `public/icon.svg` dosyasını `1024x1024` PNG olarak dışa aktarıp **Assets.xcassets → AppIcon** içine yerleştirin.

### 3. App Store Kontrol Listesi
- [ ] %100 özgün oynanış mekaniği: Gerçek zamanlı 2D sığ su dalga denklemi (PDE) ile 3D yüzey simülasyonu.
- [ ] Offline çalışma: Tüm sesler, materyaller ve çevre yansımaları prosedüreldir.
- [ ] Safe Area uyumu: Çentik ve Home Indicator boşlukları `env(safe-area-inset-*)` ile ayarlanmıştır.
- [ ] Native Haptics: `@capacitor/haptics` kurulduğunda otomatik bağlanır.
- [ ] TestFlight'ta gerçek iPhone üzerinde 60 FPS ve çoklu dokunmatik dalga tepkisini doğrulayın.
- [ ] Gizlilik: Yalnızca yerel `localStorage` kullanır, kullanıcı verisi toplamaz.

---

## English

### 1. Build & Capacitor Setup
```bash
npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/ios @capacitor/haptics
npx cap add ios
npx cap sync ios
npx cap open ios
```

### 2. Xcode & Info.plist (Portrait Lock)
1. Set your Team and Bundle ID (`com.ondra.wave3d`) under **Signing & Capabilities**.
2. Restrict **Deployment Info** strictly to **Portrait**.
3. Configure `UIStatusBarHidden = true` and `UIViewControllerBasedStatusBarAppearance = false`.
4. Export `public/icon.svg` as `1024x1024` PNG into **Assets.xcassets → AppIcon**.
