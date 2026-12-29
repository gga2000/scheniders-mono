// The cars seen most on Iraqi roads, by make, in Arabic and English, with
// the other spellings people type. Offered while a merchant or a shopper
// writes a car, and read to know that «سبورتاج» and "Kia Sportage" are one.

/** [Arabic, English, ...other spellings] */
export type CarName = readonly [ar: string, en: string, ...also: string[]];

export interface CarMake {
  name: CarName;
  models: readonly CarName[];
}

const make = (name: CarName, ...models: CarName[]): CarMake => ({ name, models });

/** The best-known of each make first. */
export const CAR_MAKES: readonly CarMake[] = [
  make(["كيا", "Kia"], ["سبورتج", "Sportage", "سبورتاج", "سبورتيج"], ["سورينتو", "Sorento", "سورنتو"], ["سيراتو", "Cerato", "سراتو", "فورتي", "Forte"], ["أوبتيما", "Optima"], ["K5", "K5", "كي 5"], ["ريو", "Rio"], ["بيكانتو", "Picanto", "مورنينك"], ["كرنفال", "Carnival", "كارنفال"], ["سيلتوس", "Seltos"], ["سول", "Soul"], ["كادينزا", "Cadenza"]),
  make(["هيونداي", "Hyundai", "هونداي", "هيونداى"], ["توسان", "Tucson", "توكسون", "توسون"], ["سنتافي", "Santa Fe", "سنتافيه", "سانتافي"], ["إلنترا", "Elantra", "النتره"], ["سوناتا", "Sonata"], ["أكسنت", "Accent"], ["أزيرا", "Azera"], ["كريتا", "Creta"], ["باليسيد", "Palisade"], ["ستاريكس", "Starex", "H1"], ["i10", "i10", "اي 10"], ["i20", "i20", "اي 20"]),
  make(["تويوتا", "Toyota", "تيوتا"], ["كورولا", "Corolla", "كرولا"], ["كامري", "Camry"], ["لاندكروزر", "Land Cruiser", "لاند كروزر"], ["برادو", "Prado", "لاندكروزر برادو", "Land Cruiser Prado"], ["هايلوكس", "Hilux", "هايلكس", "هايلوكز"], ["راف فور", "RAV4", "راف 4"], ["يارس", "Yaris", "ياريس"], ["أفالون", "Avalon"], ["هايلاندر", "Highlander"], ["فورتشنر", "Fortuner"], ["كراون", "Crown"], ["هايس", "Hiace", "هاي اس"]),
  make(["نيسان", "Nissan"], ["صني", "Sunny", "ساني"], ["باترول", "Patrol", "بترول"], ["ألتيما", "Altima"], ["إكستريل", "X-Trail", "اكس تريل"], ["ماكسيما", "Maxima"], ["سنترا", "Sentra"], ["قشقاي", "Qashqai", "كشكاي"], ["نافارا", "Navara"], ["تيدا", "Tiida"], ["باثفندر", "Pathfinder"]),
  make(["شوفروليه", "Chevrolet", "شفروليه", "شوفرليت", "شيفروليه", "Chevy"], ["ماليبو", "Malibu"], ["تاهو", "Tahoe"], ["كروز", "Cruze"], ["كامارو", "Camaro"], ["إكوينوكس", "Equinox"], ["كابتيفا", "Captiva"], ["سلفرادو", "Silverado"], ["إمبالا", "Impala"], ["أفيو", "Aveo"], ["أوبترا", "Optra"], ["سوبربان", "Suburban"]),
  make(["فورد", "Ford"], ["إكسبلورر", "Explorer"], ["فيوجن", "Fusion"], ["توروس", "Taurus"], ["F-150", "F-150", "اف 150"], ["إسكيب", "Escape"], ["إيدج", "Edge"], ["موستانك", "Mustang", "موستنج", "موستانج"], ["إكسبديشن", "Expedition"]),
  make(["دودج", "Dodge"], ["جارجر", "Charger", "تشارجر", "شارجر"], ["جالنجر", "Challenger", "تشالنجر"], ["دورانكو", "Durango", "دورانجو"], ["جيرني", "Journey"], ["رام", "Ram", "رام 1500"]),
  make(["جيب", "Jeep"], ["كراند شيروكي", "Grand Cherokee", "جراند شيروكي", "غراند شيروكي", "كراند جيروكي"], ["شيروكي", "Cherokee", "جيروكي"], ["رانكلر", "Wrangler", "رانجلر"], ["كومباس", "Compass"]),
  make(["جمسي", "GMC", "جي ام سي"], ["يوكن", "Yukon", "يوكون"], ["سييرا", "Sierra"], ["تيرين", "Terrain"], ["أكاديا", "Acadia"]),
  make(["ميتسوبيشي", "Mitsubishi", "متسوبيشي"], ["باجيرو", "Pajero"], ["لانسر", "Lancer"], ["أوتلاندر", "Outlander"], ["L200", "L200", "ال 200"], ["أتراج", "Attrage"]),
  make(["هوندا", "Honda"], ["أكورد", "Accord"], ["سيفيك", "Civic"], ["CR-V", "CR-V", "سي ار في"], ["بايلوت", "Pilot"], ["ستي", "City", "سيتي"]),
  make(["مازدا", "Mazda"], ["3", "3"], ["6", "6"], ["CX-5", "CX-5", "سي اكس 5"], ["CX-9", "CX-9", "سي اكس 9"]),
  make(["فولكس واجن", "Volkswagen", "فولكسواغن", "فولكس", "VW"], ["باسات", "Passat"], ["تيكوان", "Tiguan", "تيجوان"], ["جيتا", "Jetta"], ["كولف", "Golf", "جولف"]),
  make(["بي إم دبليو", "BMW", "بي ام"], ["X5", "X5", "اكس 5"], ["X6", "X6", "اكس 6"], ["X3", "X3", "اكس 3"], ["الفئة الثالثة", "3 Series"], ["الفئة الخامسة", "5 Series"], ["الفئة السابعة", "7 Series"]),
  make(["مرسيدس", "Mercedes", "مارسيدس", "Mercedes-Benz"], ["C-Class", "C-Class", "سي كلاس"], ["E-Class", "E-Class", "اي كلاس"], ["S-Class", "S-Class", "اس كلاس"], ["G-Class", "G-Class", "جي كلاس"], ["GLE", "GLE"]),
  make(["لكزس", "Lexus"], ["LX", "LX"], ["GX", "GX"], ["RX", "RX"], ["ES", "ES"]),
  make(["إم جي", "MG"], ["ZS", "ZS", "زد اس"], ["5", "5"], ["6", "6"], ["HS", "HS"], ["RX5", "RX5"], ["GT", "GT"]),
  make(["شيري", "Chery", "جيري"], ["تيجو 7", "Tiggo 7"], ["تيجو 8", "Tiggo 8"], ["تيجو 4", "Tiggo 4"], ["تيجو 2", "Tiggo 2"], ["أريزو", "Arrizo"]),
  make(["جيلي", "Geely"], ["كولراي", "Coolray"], ["إمكراند", "Emgrand", "امجراند"], ["توجيلا", "Tugella"], ["مونجارو", "Monjaro"], ["أزكارا", "Azkarra"]),
  make(["بايك", "BAIC"], ["X7", "X7", "اكس 7"], ["X55", "X55", "اكس 55"], ["BJ40", "BJ40"]),
  make(["هافال", "Haval"], ["H6", "H6", "اتش 6"], ["جوليون", "Jolion"], ["H9", "H9", "اتش 9"], ["داركو", "Dargo"]),
  make(["شانجان", "Changan", "جانجان"], ["CS35", "CS35", "سي اس 35"], ["CS75", "CS75", "سي اس 75"], ["CS85", "CS85", "سي اس 85"], ["UNI-T", "UNI-T"], ["UNI-K", "UNI-K"], ["إيدو", "Eado"], ["السفن", "Alsvin"]),
  make(["جيتور", "Jetour"], ["X70", "X70", "اكس 70"], ["X90", "X90", "اكس 90"], ["داشينك", "Dashing"], ["T2", "T2"]),
  make(["بي واي دي", "BYD"], ["سونك", "Song"], ["هان", "Han"], ["كين", "Qin"]),
  make(["رينو", "Renault"], ["داستر", "Duster"], ["سمبول", "Symbol"], ["لوكان", "Logan"]),
  make(["بيجو", "Peugeot"], ["بارس", "Pars"], ["206", "206"], ["207", "207"], ["301", "301"], ["405", "405"], ["2008", "2008"], ["3008", "3008"], ["5008", "5008"]),
  make(["سكودا", "Skoda"], ["أوكتافيا", "Octavia"], ["سوبيرب", "Superb"], ["كودياك", "Kodiaq"]),
  make(["سوزوكي", "Suzuki"], ["فيتارا", "Vitara"], ["سويفت", "Swift"], ["ديزاير", "Dzire"]),
  make(["إيسوزو", "Isuzu"], ["دي ماكس", "D-Max"]),
];
