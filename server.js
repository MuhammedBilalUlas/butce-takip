const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const session = require('express-session');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// SQLite veritabani baglantisi
const db = new sqlite3.Database('./veritabani.db', (err) => {
    if (err) {
        console.error('Veritabani baglanti hatasi:', err.message);
    } else {
        console.log('SQLite veritabanina basariyla baglanildi.');
    }
});

// Veritabani tablolarini olusturma
db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS kullanicilar (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ad_soyad TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        sifre TEXT NOT NULL
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS islemler (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kullanici_id INTEGER NOT NULL,
        tur TEXT NOT NULL,
        kategori TEXT NOT NULL,
        tutar REAL NOT NULL,
        tarih TEXT NOT NULL,
        aciklama TEXT
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS abonelikler (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kullanici_id INTEGER NOT NULL,
        platform TEXT NOT NULL,
        ucret REAL NOT NULL,
        odeme_gunu INTEGER NOT NULL
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS hedefler (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kullanici_id INTEGER NOT NULL,
        hedef_adi TEXT NOT NULL,
        hedef_tutar REAL NOT NULL,
        biriken_tutar REAL DEFAULT 0
    )`);
});

// Middleware ayarlari
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({
    secret: 'butce_takip_ogrenci_projesi_2026',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 2 } // 2 saat oturum suresi
}));

// Oturum kontrol ara yazilimi (Middleware)
function girisKontrol(req, res, next) {
    if (req.session && req.session.userId) {
        next();
    } else {
        res.status(401).json({ hata: 'Oturum acmaniz gerekiyor.' });
    }
}

// ================= KULLANICI ISLEMLERI =================
app.post('/api/register', (req, res) => {
    const { ad_soyad, email, sifre } = req.body;

    if (!ad_soyad || !email || !sifre) {
        return res.status(400).json({ hata: 'Lutfen tum alanlari doldurunuz.' });
    }
    if (ad_soyad.trim().length < 3) {
        return res.status(400).json({ hata: 'Ad Soyad en az 3 karakter olmalidir.' });
    }
    if (sifre.length < 4) {
        return res.status(400).json({ hata: 'Sifre en az 4 karakter olmalidir.' });
    }

    const temizEmail = email.trim().toLowerCase();
    const sql = 'INSERT INTO kullanicilar (ad_soyad, email, sifre) VALUES (?, ?, ?)';
    db.run(sql, [ad_soyad.trim(), temizEmail, sifre], function(err) {
        if (err) {
            if (err.message.includes('UNIQUE')) {
                return res.status(400).json({ hata: 'Bu e-posta adresi zaten kayitli.' });
            }
            return res.status(500).json({ hata: 'Kayit sirasinda veritabani hatasi olustu.' });
        }
        res.json({ mesaj: 'Kayit basariyla tamamlandi!' });
    });
});

app.post('/api/login', (req, res) => {
    const { email, sifre } = req.body;

    if (!email || !sifre) {
        return res.status(400).json({ hata: 'E-posta ve sifre alanlari bos birakilamaz.' });
    }

    const temizEmail = email.trim().toLowerCase();
    db.get('SELECT * FROM kullanicilar WHERE email = ? AND sifre = ?', [temizEmail, sifre], (err, row) => {
        if (err) {
            return res.status(500).json({ hata: 'Sunucu hatasi olustu.' });
        }
        if (!row) {
            return res.status(401).json({ hata: 'E-posta adresi veya sifre hatali!' });
        }
        req.session.userId = row.id;
        req.session.adSoyad = row.ad_soyad;
        res.json({ mesaj: 'Giris basarili!', adSoyad: row.ad_soyad });
    });
});

app.get('/api/logout', (req, res) => {
    req.session.destroy(() => {
        res.redirect('/index.html');
    });
});

app.get('/api/user', girisKontrol, (req, res) => {
    res.json({ id: req.session.userId, adSoyad: req.session.adSoyad });
});

// ================= GELIR / GIDER ISLEMLERI =================
app.get('/api/islemler', girisKontrol, (req, res) => {
    const sql = 'SELECT * FROM islemler WHERE kullanici_id = ? ORDER BY tarih DESC, id DESC';
    db.all(sql, [req.session.userId], (err, rows) => {
        if (err) return res.status(500).json({ hata: 'Islemler listelenemedi.' });
        res.json(rows);
    });
});

app.post('/api/islemler', girisKontrol, (req, res) => {
    const { tur, kategori, tutar, tarih, aciklama } = req.body;
    const sayiTutar = Number(tutar);

    if (!tur || !kategori || !tarih || tutar === undefined || tutar === '') {
        return res.status(400).json({ hata: 'Tur, kategori, tutar ve tarih alanlari zorunludur.' });
    }
    if (tur !== 'Gelir' && tur !== 'Gider') {
        return res.status(400).json({ hata: 'Gecersiz islem turu.' });
    }
    if (isNaN(sayiTutar) || sayiTutar <= 0) {
        return res.status(400).json({ hata: 'Tutar 0 dan buyuk gecerli bir sayi olmalidir.' });
    }

    const sql = 'INSERT INTO islemler (kullanici_id, tur, kategori, tutar, tarih, aciklama) VALUES (?, ?, ?, ?, ?, ?)';
    db.run(sql, [req.session.userId, tur, kategori.trim(), sayiTutar, tarih, (aciklama || '').trim()], function(err) {
        if (err) return res.status(500).json({ hata: 'Islem kaydedilemedi.' });
        res.json({ mesaj: 'Islem basariyla eklendi.', id: this.lastID });
    });
});

app.put('/api/islemler/:id', girisKontrol, (req, res) => {
    const { tur, kategori, tutar, tarih, aciklama } = req.body;
    const sayiTutar = Number(tutar);

    if (!tur || !kategori || !tarih || isNaN(sayiTutar) || sayiTutar <= 0) {
        return res.status(400).json({ hata: 'Duzenleme icin tum alanlari gecerli sekilde doldurunuz.' });
    }

    const sql = 'UPDATE islemler SET tur = ?, kategori = ?, tutar = ?, tarih = ?, aciklama = ? WHERE id = ? AND kullanici_id = ?';
    db.run(sql, [tur, kategori.trim(), sayiTutar, tarih, (aciklama || '').trim(), req.params.id, req.session.userId], function(err) {
        if (err) return res.status(500).json({ hata: 'Islem guncellenemedi.' });
        if (this.changes === 0) return res.status(404).json({ hata: 'Guncellenecek kayit bulunamadi.' });
        res.json({ mesaj: 'Islem guncellendi.' });
    });
});

app.delete('/api/islemler/:id', girisKontrol, (req, res) => {
    db.run('DELETE FROM islemler WHERE id = ? AND kullanici_id = ?', [req.params.id, req.session.userId], function(err) {
        if (err) return res.status(500).json({ hata: 'Islem silinemedi.' });
        res.json({ mesaj: 'Islem silindi.' });
    });
});

// ================= ABONELIKLER =================
app.get('/api/abonelikler', girisKontrol, (req, res) => {
    db.all('SELECT * FROM abonelikler WHERE kullanici_id = ? ORDER BY odeme_gunu ASC', [req.session.userId], (err, rows) => {
        if (err) return res.status(500).json({ hata: 'Abonelikler getirilemedi.' });
        res.json(rows);
    });
});

app.post('/api/abonelikler', girisKontrol, (req, res) => {
    const { platform, ucret, odeme_gunu } = req.body;
    const sayiUcret = Number(ucret);
    const sayiGun = parseInt(odeme_gunu, 10);

    if (!platform || platform.trim() === '') {
        return res.status(400).json({ hata: 'Platform veya fatura adi bos birakilamaz.' });
    }
    if (isNaN(sayiUcret) || sayiUcret <= 0) {
        return res.status(400).json({ hata: 'Aylik ucret 0 dan buyuk olmalidir.' });
    }
    if (isNaN(sayiGun) || sayiGun < 1 || sayiGun > 31) {
        return res.status(400).json({ hata: 'Odeme gunu 1 ile 31 arasinda olmalidir.' });
    }

    const sql = 'INSERT INTO abonelikler (kullanici_id, platform, ucret, odeme_gunu) VALUES (?, ?, ?, ?)';
    db.run(sql, [req.session.userId, platform.trim(), sayiUcret, sayiGun], function(err) {
        if (err) return res.status(500).json({ hata: 'Abonelik eklenemedi.' });
        res.json({ mesaj: 'Abonelik eklendi.' });
    });
});

app.delete('/api/abonelikler/:id', girisKontrol, (req, res) => {
    db.run('DELETE FROM abonelikler WHERE id = ? AND kullanici_id = ?', [req.params.id, req.session.userId], function(err) {
        if (err) return res.status(500).json({ hata: 'Abonelik silinemedi.' });
        res.json({ mesaj: 'Abonelik silindi.' });
    });
});

// ================= BIRIKIM HEDEFLERI =================
app.get('/api/hedefler', girisKontrol, (req, res) => {
    db.all('SELECT * FROM hedefler WHERE kullanici_id = ? ORDER BY id DESC', [req.session.userId], (err, rows) => {
        if (err) return res.status(500).json({ hata: 'Hedefler getirilemedi.' });
        res.json(rows);
    });
});

app.post('/api/hedefler', girisKontrol, (req, res) => {
    const { hedef_adi, hedef_tutar, biriken_tutar } = req.body;
    const sayiHedef = Number(hedef_tutar);
    const sayiBiriken = biriken_tutar === '' || biriken_tutar === undefined ? 0 : Number(biriken_tutar);

    if (!hedef_adi || hedef_adi.trim() === '') {
        return res.status(400).json({ hata: 'Hedef adi bos birakilamaz.' });
    }
    if (isNaN(sayiHedef) || sayiHedef <= 0) {
        return res.status(400).json({ hata: 'Hedef tutari 0 dan buyuk olmalidir.' });
    }
    if (isNaN(sayiBiriken) || sayiBiriken < 0) {
        return res.status(400).json({ hata: 'Baslangic birikimi negatif olamaz.' });
    }

    const sql = 'INSERT INTO hedefler (kullanici_id, hedef_adi, hedef_tutar, biriken_tutar) VALUES (?, ?, ?, ?)';
    db.run(sql, [req.session.userId, hedef_adi.trim(), sayiHedef, sayiBiriken], function(err) {
        if (err) return res.status(500).json({ hata: 'Hedef olusturulamadi.' });
        res.json({ mesaj: 'Hedef basariyla olusturuldu.' });
    });
});

app.put('/api/hedefler/:id/ekle', girisKontrol, (req, res) => {
    const sayiEklenen = Number(req.body.eklenen_tutar);

    if (isNaN(sayiEklenen) || sayiEklenen <= 0) {
        return res.status(400).json({ hata: 'Eklenecek tutar 0 dan buyuk olmalidir.' });
    }

    const sql = 'UPDATE hedefler SET biriken_tutar = biriken_tutar + ? WHERE id = ? AND kullanici_id = ?';
    db.run(sql, [sayiEklenen, req.params.id, req.session.userId], function(err) {
        if (err) return res.status(500).json({ hata: 'Para eklenemedi.' });
        if (this.changes === 0) return res.status(404).json({ hata: 'Hedef bulunamadi.' });
        res.json({ mesaj: 'Birikim tutari guncellendi.' });
    });
});

// YENI EKLENEN: Birikim hedefinden para cikarma
app.put('/api/hedefler/:id/cikar', girisKontrol, (req, res) => {
    const sayiCikarilan = Number(req.body.cikarilan_tutar);

    if (isNaN(sayiCikarilan) || sayiCikarilan <= 0) {
        return res.status(400).json({ hata: 'Cikarilacak tutar 0 dan buyuk olmalidir.' });
    }

    db.get('SELECT biriken_tutar FROM hedefler WHERE id = ? AND kullanici_id = ?', [req.params.id, req.session.userId], (err, row) => {
        if (err) return res.status(500).json({ hata: 'Hedef kontrol edilemedi.' });
        if (!row) return res.status(404).json({ hata: 'Hedef bulunamadi.' });

        if (sayiCikarilan > Number(row.biriken_tutar)) {
            return res.status(400).json({ hata: 'Cikarilacak tutar mevcut birikimden fazla olamaz.' });
        }

        const yeniTutar = Number((Number(row.biriken_tutar) - sayiCikarilan).toFixed(2));
        db.run('UPDATE hedefler SET biriken_tutar = ? WHERE id = ? AND kullanici_id = ?', [yeniTutar, req.params.id, req.session.userId], function(err2) {
            if (err2) return res.status(500).json({ hata: 'Para cikarilamadi.' });
            res.json({ mesaj: 'Birikimden tutar cikarildi.' });
        });
    });
});

app.delete('/api/hedefler/:id', girisKontrol, (req, res) => {
    db.run('DELETE FROM hedefler WHERE id = ? AND kullanici_id = ?', [req.params.id, req.session.userId], function(err) {
        if (err) return res.status(500).json({ hata: 'Hedef silinemedi.' });
        res.json({ mesaj: 'Hedef silindi.' });
    });
});

app.listen(PORT, () => {
    console.log(`Sunucu http://localhost:${PORT} adresinde calisiyor.`);
});