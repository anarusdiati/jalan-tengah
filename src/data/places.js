// Contoh data (fiktif) untuk prototipe. Ganti dengan data Google Places / backend nanti.
/* ---------- data ---------- */
export const COLORS=['#6470e2','#e0567a','#e07b00','#11865a','#0e7490','#b45309','#8a4fd8'];
export const AREAS={
 depok:{l:'Depok · Margonda',lat:-6.392,lng:106.823,rail:1},
 bekasi:{l:'Bekasi Kota',lat:-6.237,lng:106.995,rail:1},
 bsd:{l:'BSD, Tangsel',lat:-6.300,lng:106.668,rail:1},
 kebonjeruk:{l:'Kebon Jeruk, Jakbar',lat:-6.193,lng:106.768,rail:0},
 cibubur:{l:'Cibubur',lat:-6.366,lng:106.887,rail:0},
 gading:{l:'Kelapa Gading, Jakut',lat:-6.158,lng:106.905,rail:0},
 ciputat:{l:'Ciputat',lat:-6.309,lng:106.752,rail:0},
 kemayoran:{l:'Kemayoran, Jakpus',lat:-6.162,lng:106.850,rail:1},
 pasming:{l:'Pasar Minggu',lat:-6.284,lng:106.844,rail:1},
 tangerang:{l:'Tangerang Kota',lat:-6.178,lng:106.632,rail:1}
};
export const HUBS=[['Blok M',-6.244,106.799,1],['Senopati',-6.231,106.809,0],['Kemang',-6.262,106.814,0],['Tebet',-6.226,106.857,1],['Kuningan',-6.229,106.831,1],['Cikini',-6.199,106.841,1],['Manggarai',-6.210,106.850,1],['Cawang',-6.243,106.869,1],['Kota Tua',-6.136,106.813,1],['Kelapa Gading',-6.159,106.905,0],['Grogol',-6.167,106.790,1],['Pondok Indah',-6.266,106.784,1],['Bintaro',-6.272,106.730,1],['BSD',-6.302,106.652,1],['Margonda',-6.372,106.833,1],['Pasar Minggu',-6.284,106.844,1],['Jatinegara',-6.215,106.870,1],['Kalimalang',-6.246,106.930,0]].map(h=>({n:h[0],lat:h[1],lng:h[2],rail:h[3]}));
export const HB=Object.fromEntries(HUBS.map(h=>[h.n,h]));
export const CATS={kafe:'Kafe',buku:'Toko buku',kerja:'Coworking',makan:'Makan',taman:'Taman'};
export const TAGS={colokan:'Colokan',wifi:'Wi-Fi',tenang:'Tenang',mushola:'Mushola',outdoor:'Outdoor',parkir:'Parkir luas',ac:'Ber-AC',rame:'Seru rame-rame'};
// name, cat, hub, price(rb/orang), close hour, rating, tags, capacity, reviews(rb), AI summary
export const RAW=[
['Kopi Lereng','kafe','Tebet',45,23,4.6,'colokan wifi tenang mushola ac',6,1.2,'Favorit buat nugas: colokan hampir di tiap meja dan wifi stabil. Lewat jam 4 sore mulai ramai, datang lebih awal kalau mau meja panjang.'],
['Toko Buku Lembar','buku','Tebet',35,21,4.7,'tenang ac colokan',4,0.6,'Toko buku indie dengan pojok baca dan kopi saring. Hari kerja sepi; weekend ada diskusi buku jam 4.'],
['Warung Sambal Tebet','makan','Tebet',40,22,4.5,'rame mushola parkir',12,2.3,'Porsinya besar dan harganya bersahabat. Meja panjang muat rombongan, tapi antre di jam makan.'],
['Taman Rindang Tebet','taman','Tebet',0,18,4.4,'outdoor mushola',30,0.9,'Hijau dan teduh buat piknik sore. Hindari jam 12 sampai 2 siang karena panas.'],
['Ruang Temu Cowork','kerja','Kuningan',75,22,4.4,'colokan wifi ac tenang mushola',10,0.4,'Ruang meeting bisa dipesan per jam, wifi kencang, kopi gratis. Cocok buat kerja kelompok.'],
['Kedai Halaman','kafe','Kuningan',55,24,4.3,'outdoor colokan wifi rame',8,1.6,'Halaman luas dan sebagian ber-AC. Ramai banget Jumat malam, playlist enak kata banyak orang.'],
['Mie Kuah Pak Darto','makan','Kuningan',30,23,4.6,'rame parkir',6,3.1,'Kuah kaldunya juara menurut mayoritas ulasan. Tempat sederhana, cepat saji.'],
['Rak Bekas Blok M','buku','Blok M',25,21,4.5,'ac',4,0.8,'Surga buku bekas dan zine, harga bisa ditawar. Lorongnya sempit, enak buat 2 sampai 4 orang.'],
['Kopi Teras M','kafe','Blok M',40,25,4.5,'colokan wifi outdoor rame',10,2.0,'Buka sampai dini hari, cocok buat nongkrong habis kerja. Dekat MRT, gampang buat yang naik transportasi umum.'],
['Sate Taichan Melawai','makan','Blok M',35,26,4.4,'rame outdoor',10,2.7,'Pedasnya bisa diatur, tempat lesehan seru buat rame-rame. Parkir motor terbatas.'],
['Taman Literasi Blok M','taman','Blok M',0,22,4.6,'outdoor mushola tenang',20,1.4,'Taman dengan perpustakaan kecil dan bangku banyak. Sore paling enak, ada jajanan di sekitar.'],
['Lantai Dua Coffee','kafe','Senopati',65,23,4.5,'ac wifi tenang',6,0.9,'Interior tenang dan estetik, kopinya konsisten. Harga agak di atas rata-rata.'],
['Dapur Rempah','makan','Senopati',90,23,4.7,'ac mushola parkir',14,1.1,'Masakan Nusantara yang rapi, ruang privat untuk rombongan. Reservasi disarankan saat weekend.'],
['Galeri & Kopi Kenari','kafe','Kemang',55,22,4.4,'outdoor tenang colokan',8,0.7,'Kafe di dalam galeri seni, halamannya rindang. Tenang di siang hari.'],
['Buku Kemang','buku','Kemang',40,21,4.6,'ac tenang colokan wifi',6,0.5,'Koleksi buku impor dan lokal, ada meja baca dengan colokan. Staf ramah kasih rekomendasi.'],
['Kopi Rel Cikini','kafe','Cikini',35,23,4.5,'colokan wifi rame',6,1.3,'Lima menit jalan dari stasiun Cikini. Ramai mahasiswa, colokan cukup banyak.'],
['Pustaka Menteng','buku','Cikini',30,20,4.6,'tenang ac',4,0.4,'Toko buku tua dengan koleksi sastra dan sejarah. Tutup lebih awal, cocok buat siang.'],
['Bakmi Cikini Lama','makan','Cikini',45,21,4.6,'rame ac',8,2.2,'Bakmi legendaris, antre singkat tapi cepat. Meja agak sempit untuk lebih dari 6 orang.'],
['Hub Manggarai Space','kerja','Manggarai',60,21,4.3,'colokan wifi ac mushola',12,0.3,'Coworking di dekat stasiun transit, gampang dari jalur Bogor dan Bekasi. Day pass termasuk kopi.'],
['Kopi Pinggir Kali','kafe','Cawang',30,24,4.2,'outdoor colokan parkir mushola',10,0.8,'Murah dan santai, parkir luas. Di luar agak bising dari jalan raya.'],
['Saung Kebun','makan','Pasar Minggu',50,22,4.5,'outdoor mushola parkir',20,1.5,'Makan lesehan di saung pinggir kebun, pas buat rombongan besar dan keluarga.'],
['Kopi Ranting','kafe','Pasar Minggu',35,23,4.4,'colokan wifi tenang',6,0.6,'Kecil tapi nyaman, pilihan manual brew lengkap. Dekat stasiun Pasar Minggu.'],
['Kopi Kampus Margonda','kafe','Margonda',30,24,4.4,'colokan wifi rame mushola',12,1.9,'Langganan mahasiswa: murah, buka sampai tengah malam, colokan di mana-mana.'],
['Lapak Buku Kukusan','buku','Margonda',25,21,4.3,'tenang',3,0.2,'Buku bekas murah dekat kampus. Tempatnya kecil, lebih cocok mampir sebentar.'],
['Teras BSD','kafe','BSD',50,22,4.4,'outdoor parkir colokan wifi',12,1.1,'Taman dan danau buatan di depan, parkir lega. Sore hari banyak keluarga.'],
['Cowork Serpong','kerja','BSD',70,21,4.5,'colokan wifi ac tenang mushola',10,0.3,'Ruang kerja terang dengan meja panjang. Weekend lebih sepi.'],
['Kopi Kalimalang','kafe','Kalimalang',30,23,4.3,'colokan parkir rame',8,0.9,'Pinggir kanal, banyak meja panjang. Macet di jam pulang kantor.'],
['Kopi Tanjung Duren','kafe','Grogol',40,24,4.4,'colokan wifi rame ac',8,1.4,'Dekat kampus, buka sampai tengah malam. Menu non-kopi juga banyak.'],
['Kedai Kolonial','kafe','Kota Tua',45,22,4.3,'outdoor rame',10,2.5,'Bangunan tua yang fotogenik. Ramai turis di weekend, datang pagi biar dapat tempat.'],
['Buku Kota','buku','Kota Tua',30,19,4.5,'ac tenang',4,0.3,'Toko buku sejarah Jakarta dan peta antik. Kecil tapi menarik.'],
['Kopi Boulevard','kafe','Kelapa Gading',50,23,4.4,'ac wifi colokan parkir',10,1.2,'Luas dan dingin, parkir gampang. Banyak meja untuk kerja.'],
['Dapur Ladang','makan','Pondok Indah',70,22,4.5,'ac mushola parkir',16,1.0,'Masakan rumahan dengan ruang besar, cocok buat acara kecil.'],
['Taman Hutan Kota Pondok','taman','Pondok Indah',0,18,4.5,'outdoor tenang',40,0.7,'Jalur jogging teduh dan lapangan rumput. Bawa tikar sendiri.'],
['Kopi Sektor 9','kafe','Bintaro',40,23,4.4,'colokan wifi parkir',8,0.8,'Dekat stasiun Jurangmangu, nyaman buat kerja. Parkir lumayan.'],
['Kopi Stasiun Lama','kafe','Jatinegara',30,22,4.3,'colokan rame',6,0.7,'Di dekat stasiun Jatinegara, murah dan cepat. Bisa bising saat kereta lewat.'],
['Ruang Baca Cawang','buku','Cawang',30,21,4.4,'tenang ac colokan wifi',5,0.3,'Toko buku kecil dengan kopi, jarang penuh. Akses gampang dari LRT dan KRL.']
];
export const STREETS=['Jl. Kenanga','Jl. Melati','Jl. Cempaka','Jl. Flamboyan','Jl. Bungur','Jl. Mahoni','Jl. Kemuning','Jl. Damar'];
let seed=7;// seeded random so sample place positions stay stable
const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
export const PL=RAW.map((r,i)=>{const h=HB[r[2]];return{id:i,n:r[0],cat:r[1],hub:r[2],price:r[3],close:r[4],rate:r[5],tags:r[6].split(' '),cap:r[7],rev:r[8],sum:r[9],lat:h.lat+(rnd()-.5)*.014,lng:h.lng+(rnd()-.5)*.014,addr:STREETS[i%8]+' No. '+(3+Math.floor(rnd()*80))+', '+r[2]}});
export const HIST={Raka:2,Sasa:1};

