// Ortak Ust Menu (Navbar) Component Olusturucu
function navbarOlustur(aktifSayfa) {
    const alan = document.getElementById('navbarAlani');
    if (!alan) return;

    alan.innerHTML = `
    <nav class="navbar navbar-expand-lg navbar-dark bg-primary">
      <div class="container">
        <a class="navbar-brand" href="dashboard.html">BütçeTakip</a>
        <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNav">
          <span class="navbar-toggler-icon"></span>
        </button>
        <div class="collapse navbar-collapse" id="navbarNav">
          <ul class="navbar-nav me-auto">
            <li class="nav-item"><a class="nav-link ${aktifSayfa === 'dashboard' ? 'active fw-bold' : ''}" href="dashboard.html">Özet Paneli</a></li>
            <li class="nav-item"><a class="nav-link ${aktifSayfa === 'islem-ekle' ? 'active fw-bold' : ''}" href="islem-ekle.html">Gelir/Gider Ekle</a></li>
            <li class="nav-item"><a class="nav-link ${aktifSayfa === 'islemler' ? 'active fw-bold' : ''}" href="islemler.html">İşlem Geçmişi</a></li>
            <li class="nav-item"><a class="nav-link ${aktifSayfa === 'abonelikler' ? 'active fw-bold' : ''}" href="abonelikler.html">Aboneliklerim</a></li>
            <li class="nav-item"><a class="nav-link ${aktifSayfa === 'hedefler' ? 'active fw-bold' : ''}" href="hedefler.html">Birikim Hedefleri</a></li>
          </ul>
          <span class="navbar-text text-white me-3">Merhaba, <strong id="kullaniciAdi">Kullanıcı</strong></span>
          <a href="/api/logout" class="btn btn-outline-light btn-sm">Çıkış Yap</a>
        </div>
      </div>
    </nav>`;
}

// Oturum kontrolu yapan yardimci fonksiyon
async function oturumKontrol() {
    try {
        const res = await fetch('/api/user');
        if (!res.ok) {
            window.location.href = 'login.html';
            return null;
        }
        const user = await res.json();
        const kullaniciSpan = document.getElementById('kullaniciAdi');
        if (kullaniciSpan) {
            kullaniciSpan.innerText = user.adSoyad;
        }
        return user;
    } catch (err) {
        console.error('Oturum kontrol hatasi:', err);
        window.location.href = 'login.html';
        return null;
    }
}

// Hata veya basari mesaji gosterme
function mesajGoster(elementId, mesaj, tur) {
    const kutu = document.getElementById(elementId);
    if (!kutu) return;
    kutu.innerHTML = `<div class="alert alert-${tur} alert-dismissible fade show" role="alert">
        ${metinTemizle(mesaj)}
        <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
    </div>`;
}

// XSS onleme icin basit metin temizleme
function metinTemizle(str) {
    if (str === null || str === undefined) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
// Tutarlari Turkce binlik ve ondalik ayraciyla gosterir (orn: 60.000,00 TL)
function paraFormatla(tutar) {
    const sayi = Number(tutar);
    if (isNaN(sayi)) return '0,00 TL';
    return sayi.toLocaleString('tr-TR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }) + ' TL';
}