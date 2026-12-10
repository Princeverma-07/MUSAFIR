import { haversineDistanceKm, STARTING_CITIES } from '../data/indianCities.ts';
import {
  HILL_AND_NE_STATES,
  ISLAND_STATES,
  METRO_RAIL_CITY_KEYWORDS,
  resolveDestinationTransitHub,
  resolveOriginTransitHub,
  TIER1_METRO_STATES_OR_CITIES,
} from '../data/indianTransitHubs.ts';
import type {
  AccommodationCategory,
  AccommodationOptionEstimate,
  BusCategory,
  CarType,
  FlightClass,
  FoodBudgetTier,
  FoodMealItemEstimate,
  IndiaDestination,
  LocalTransportCategory,
  LocalTransportOptionMeta,
  RoomSharingMode,
  SmartBudgetInputs,
  SmartBudgetResult,
  TrainClass,
  TrainType,
} from '../types.ts';

export const IRCTC_OFFICIAL_FARE_URL =
  'https://www.indianrail.gov.in/enquiry/FARE/FareEnquiry.jsp';

export const DATASET_LAST_UPDATED = '2026-11-26';

export const TRAIN_CLASSES: TrainClass[] = [
  'General / Unreserved',
  'Second Sitting (2S)',
  'Sleeper (SL)',
  'AC Chair Car (CC)',
  'AC 3 Tier (3A)',
  'AC 2 Tier (2A)',
  'AC First Class (1A)',
];

export const TRAIN_TYPES: TrainType[] = [
  'Mail / Express',
  'Superfast Express',
  'Rajdhani / Shatabdi / Vande Bharat',
];

export const BUS_CATEGORIES: BusCategory[] = [
  'Ordinary',
  'Express',
  'Deluxe',
  'AC Seater',
  'AC Sleeper',
  'Volvo',
];

export const FLIGHT_CLASSES: FlightClass[] = [
  'Economy',
  'Premium Economy',
  'Business Class',
];

export const CAR_TYPES: CarType[] = ['Hatchback', 'Sedan', 'SUV', 'Shared Taxi'];

export const ACCOMMODATION_CATEGORIES: AccommodationCategory[] = [
  'Hostel',
  'Budget Hotel',
  'Standard Hotel',
  'Premium Hotel',
  'Homestay',
  'Guesthouse',
];

export const FOOD_TIERS: FoodBudgetTier[] = [
  'Budget Food',
  'Standard Food',
  'Premium Food',
];

export function isHillOrNortheast(dest: IndiaDestination): boolean {
  if (HILL_AND_NE_STATES.has(dest.state)) return true;
  if (dest.category === 'Mountains') return true;
  const hay = `${dest.name || ''} ${dest.district || ''} ${(dest.tags || []).join(' ')}`.toLowerCase();
  return /\b(hill|valley|peak|pass|trek|darjeeling|kalimpong|ooty|kodaikanal|munnar|coonoor|coorg|chikmagalur|araku|pachmarhi|mount abu|saputara|mahabaleshwar|lonavala|matheran)\b/.test(
    hay
  );
}

export function getDestinationCostIndex(dest: IndiaDestination): {
  index: number;
  tierLabel: string;
} {
  const hay = `${dest.id} ${dest.name} ${dest.district} ${dest.state}`.toLowerCase();
  if (ISLAND_STATES.has(dest.state)) {
    return { index: 1.32, tierLabel: 'Island Territory Logistics Factor' };
  }
  if (
    /\b(leh|ladakh|pangong|nubra|spiti|zanskar|tawang|lachung|lachen|hanle)\b/.test(
      hay
    )
  ) {
    return { index: 1.24, tierLabel: 'High-Altitude Remote Factor' };
  }
  if (TIER1_METRO_STATES_OR_CITIES.some((k) => hay.includes(k))) {
    return { index: 1.22, tierLabel: 'Metro / Peak Coastal Tier' };
  }
  if (isHillOrNortheast(dest)) {
    return { index: 1.06, tierLabel: 'Hill & Northeast Regional Tier' };
  }
  if (
    /\b(jaipur|udaipur|jodhpur|jaisalmer|agra|varanasi|lucknow|pune|kochi|mysuru|amritsar|shimla|manali|rishikesh|mussoorie|nainital|pondicherry|puducherry)\b/.test(
      hay
    )
  ) {
    return { index: 1.04, tierLabel: 'Popular Heritage / Tourist Hub' };
  }
  return { index: 0.94, tierLabel: 'Budget-Friendly District Town' };
}

export function getAvailableLocalTransport(
  dest: IndiaDestination,
  days: number,
  students: number,
  dailyKm: number
): LocalTransportOptionMeta[] {
  const hay = `${dest.id || ''} ${dest.name || ''} ${dest.district || ''} ${dest.state || ''} ${dest.description || ''}`.toLowerCase();
  const isIsland = ISLAND_STATES.has(dest.state);
  const isLakshadweep = dest.state === 'Lakshadweep';
  const isHill = isHillOrNortheast(dest);
  const isMetro = METRO_RAIL_CITY_KEYWORDS.some(
    (k) =>
      dest.name.toLowerCase().includes(k) ||
      dest.district.toLowerCase().includes(k) ||
      (dest.state === 'Delhi' && k === 'delhi')
  );
  const isHighMountainOrNEHill =
    dest.state === 'Ladakh' ||
    dest.state === 'Sikkim' ||
    dest.state === 'Arunachal Pradesh' ||
    dest.state === 'Nagaland' ||
    dest.state === 'Mizoram' ||
    /\b(spiti|keylong|zanskar|tawang|mokokchung|gangtok|pelling|lachung)\b/.test(
      hay
    );
  const { index: costIdx } = getDestinationCostIndex(dest);
  const safeDays = Math.max(1, days);
  const safeStudents = Math.max(1, students);
  const km = Math.max(5, Math.min(120, dailyKm));

  const options: LocalTransportOptionMeta[] = [];

  const pushOpt = (
    category: LocalTransportCategory,
    note: string,
    pricingUnit: 'per-seat' | 'per-vehicle',
    maxPassengersPerUnit: number,
    baseFlagInr: number,
    perKmInr: number,
    flatDailyMode = false
  ) => {
    const rawPerUnitDay = flatDailyMode
      ? baseFlagInr * costIdx + Math.max(0, km - 20) * perKmInr
      : (baseFlagInr + km * perKmInr) * costIdx;

    const unitsNeeded =
      pricingUnit === 'per-seat'
        ? safeStudents
        : Math.ceil(safeStudents / maxPassengersPerUnit);

    const dailyGroup = Math.max(
      20 * safeStudents,
      Math.round(rawPerUnitDay * unitsNeeded)
    );
    const totalGroup = dailyGroup * safeDays;
    const perPersonDaily = Math.round(dailyGroup / safeStudents);

    options.push({
      category,
      note,
      pricingUnit,
      maxPassengersPerUnit,
      minDailyPerPersonInr: Math.max(15, Math.round(perPersonDaily * 0.85)),
      maxDailyPerPersonInr: Math.round(perPersonDaily * 1.25),
      dailyEstimateForGroupInr: dailyGroup,
      totalEstimateForGroupInr: totalGroup,
    });
  };

  if (isMetro) {
    pushOpt(
      'Metro',
      `Urban Metro rail network available across ${dest.district} corridors`,
      'per-seat',
      1,
      20,
      2.6
    );
  }

  if (!isLakshadweep) {
    pushOpt(
      'Local Bus',
      isHill
        ? `State/district local buses serving ${dest.district} routes`
        : `City & regional public buses in ${dest.district}`,
      'per-seat',
      1,
      15,
      1.8
    );
  }

  if (!isHighMountainOrNEHill && !isLakshadweep) {
    pushOpt(
      'Auto Rickshaw',
      isIsland
        ? `Local town auto-rickshaws around ${dest.name}`
        : `Metered or negotiated auto-rickshaws (up to 3 students/auto)`,
      'per-vehicle',
      3,
      40,
      14
    );
  }

  if (!isHill && !isIsland) {
    pushOpt(
      'E-Rickshaw',
      `Short-hop shared e-rickshaws around central ${dest.name} & ghats/markets`,
      'per-seat',
      1,
      15,
      3.5
    );
  }

  if (isHill || dest.category === 'Wildlife' || dest.category === 'Mountains') {
    pushOpt(
      'Shared Jeep',
      `Point-to-point shared Sumo/Bolero/jeep stands in ${dest.district}, ${dest.state}`,
      'per-seat',
      1,
      60,
      5.2
    );
  }

  if (!isLakshadweep && dest.category !== 'Wildlife') {
    pushOpt(
      'Scooty Rental',
      `Self-ride gearless scooter rental (max 2 students/scooty, excl. heavy fuel)`,
      'per-vehicle',
      2,
      450,
      4.5,
      true
    );
    pushOpt(
      'Bike Rental',
      `Two-wheeler / Enfield motorcycle rental (max 2 students/bike + fuel)`,
      'per-vehicle',
      2,
      850,
      5.5,
      true
    );
  }

  pushOpt(
    'Taxi / Cab',
    isLakshadweep
      ? 'Authorized island transfer cab / boat shuttle'
      : `Point-to-point local sightseeing cab (up to 4 students/cab)`,
    'per-vehicle',
    4,
    250,
    isHill || isIsland ? 24 : 18
  );

  return options;
}

function getCuisineProfile(dest: IndiaDestination): {
  cuisineLabel: string;
  breakfastDish: string;
  lunchDish: string;
  dinnerDish: string;
  streetFoodDish: string;
  specialDish: string;
  teaSnackDish: string;
} {
  const hay = `${dest.id} ${dest.name} ${dest.district} ${dest.state}`.toLowerCase();
  const foods = dest.localFood || [];
  const f0 = foods[0] || 'Regional Thali';
  const f1 = foods[1] || 'Local Street Plate';
  const f2 = foods[2] || 'Traditional Curry & Bread';
  const f3 = foods[3] || 'Signature Sweets / Snack';
  const f4 = foods[4] || 'Masala Chai & Local Snack';

  if (hay.includes('mokokchung') || dest.state === 'Nagaland') {
    return {
      cuisineLabel: 'Naga Cuisine & Bamboo Shoot Specialties',
      breakfastDish: `Sticky rice cake, eggs & black tea (${f4})`,
      lunchDish: `Naga Rice Thali with ${f0}`,
      dinnerDish: `${f2} with smoked/fermented chutney (${f1})`,
      streetFoodDish: `${f3} & local Ao evening stall snacks`,
      specialDish: `${f0} & ${f2} (authentic Naga bamboo shoot dishes)`,
      teaSnackDish: 'Local Naga black tea, momos & boiled corn',
    };
  }
  if (dest.state === 'Delhi' || hay.includes('delhi')) {
    return {
      cuisineLabel: 'North Indian Cuisine & Old Delhi Street Food',
      breakfastDish: 'Bedmi Poori-Aloo / Paranthe Wali Gali Stuffed Paratha',
      lunchDish: 'North Indian Rajma Chawal / Chole Bhature',
      dinnerDish: 'Dal Makhani, Tandoori Roti & Paneer / Mughlai curry',
      streetFoodDish: 'Old Delhi Aloo Tikki, Dahi Bhalla & Golgappe',
      specialDish: 'Chandni Chowk Chole Bhature, Nihari & Jalebi',
      teaSnackDish: 'Kulhad Masala Chai, Samosa & Momos',
    };
  }
  if (hay.includes('jaipur')) {
    return {
      cuisineLabel: 'Rajasthani Thali & Jaipur Street Specialties',
      breakfastDish: 'Pyaaz Kachori, Mirchi Vada & Jalebi',
      lunchDish: 'Traditional Rajasthani Thali (Gatte ki Sabzi, Ker Sangri)',
      dinnerDish: 'Dal Baati Churma & Missi Roti',
      streetFoodDish: 'LMB/Johari Bazaar Golgappe & Masala Chhach',
      specialDish: 'Authentic Dal Baati Churma & Ghewar',
      teaSnackDish: 'Kulhad Chai, Mawa Kachori & Lassi',
    };
  }
  if (hay.includes('varanasi') || hay.includes('kashi')) {
    return {
      cuisineLabel: 'Banarasi Cuisine & Heritage Ghat Street Food',
      breakfastDish: 'Banarasi Kachori Sabzi & hot Jalebi',
      lunchDish: 'Poorvanchal Veg Thali with Baati Chokha',
      dinnerDish: 'Banarasi Aloo Dum, Dal & Phulka',
      streetFoodDish: 'Tamatar Chaat, Palak Patta Chaat & Chura Matar',
      specialDish: 'Malaiyyo (winter), Banarasi Thandai & Kulhad Lassi',
      teaSnackDish: 'Lemon Chai at Assi Ghat & Banarasi Paan',
    };
  }
  if (hay.includes('mumbai') || hay.includes('thane')) {
    return {
      cuisineLabel: 'Mumbai Street Food & Coastal Maharashtrian Meals',
      breakfastDish: 'Hot Kanda Poha / Bun Maska & Irani Chai',
      lunchDish: 'Mumbai Veg/Fish Thali or Zunka Bhakri',
      dinnerDish: 'Pav Bhaji, Tawa Pulao & coastal curry',
      streetFoodDish: 'Classic Vada Pav, Bhel Puri & Sev Puri',
      specialDish: 'Misal Pav, Bombay Sandwich & Malvani meals',
      teaSnackDish: 'Cutting Chai, Vada Pav & Sabudana Vada',
    };
  }
  if (hay.includes('lucknow')) {
    return {
      cuisineLabel: 'Awadhi Cuisine & Lucknowi Street Classics',
      breakfastDish: 'Khasta Kachori / Nihari Kulcha & Sheermal',
      lunchDish: 'Lucknowi Veg/Awadhi Biryani & Raita',
      dinnerDish: 'Tunday Galouti Kabab, Ulte Tawe ka Paratha & Paneer Pasanda',
      streetFoodDish: 'Hazratganj Basket Chaat & Matar Chaat',
      specialDish: 'Tunday Kabab, Awadhi Dum Biryani & Makhan Malai',
      teaSnackDish: 'Kashmiri Pink Chai / Kulhad Chai & Malai Gilori',
    };
  }

  return {
    cuisineLabel: `${dest.state} Regional Cuisine (${f0})`,
    breakfastDish: `${f0} / regional morning breakfast`,
    lunchDish: `${dest.state} student thali with ${f1}`,
    dinnerDish: `Local meal featuring ${f2}`,
    streetFoodDish: `${f3} from local ${dest.name} markets`,
    specialDish: `${f0} & ${f1} (local specialty of ${dest.district})`,
    teaSnackDish: `${f4}`,
  };
}

function getTierMultiplier(tier: FoodBudgetTier): number {
  if (tier === 'Budget Food') return 1.0;
  if (tier === 'Standard Food') return 1.58;
  return 2.45;
}

export function computeFoodSummary(
  dest: IndiaDestination,
  days: number,
  students: number,
  tier: FoodBudgetTier,
  mealsPerDay: number,
  manualAverageMealInr?: number | null
) {
  const safeDays = Math.max(1, days);
  const safeStudents = Math.max(1, students);
  const safeMeals = Math.max(1, Math.min(5, Math.round(mealsPerDay)));
  const { index: costIdx } = getDestinationCostIndex(dest);
  const profile = getCuisineProfile(dest);

  // Base average budget meal cost from destination dataset (typically 250-400/day across 3 meals -> 85-135/meal)
  const baseFoodDay = Number(dest.budget?.foodPerDayInr) || 300;
  const datasetMealBase = Math.max(
    75,
    Math.round((baseFoodDay / 3) * (0.88 + (costIdx - 1) * 0.6))
  );
  const tierMult = getTierMultiplier(tier);

  const mkItem = (
    slot: FoodMealItemEstimate['slot'],
    dishHighlight: string,
    slotFactor: number
  ): FoodMealItemEstimate => {
    const avg = Math.round(datasetMealBase * tierMult * slotFactor);
    return {
      slot,
      dishHighlight,
      perServingInr: avg,
      minInr: Math.max(15, Math.round(avg * 0.78)),
      maxInr: Math.round(avg * 1.28),
    };
  };

  const items: FoodMealItemEstimate[] = [
    mkItem('Breakfast', profile.breakfastDish, 0.72),
    mkItem('Lunch', profile.lunchDish, 1.15),
    mkItem('Dinner', profile.dinnerDish, 1.22),
    mkItem('Street Food', profile.streetFoodDish, 0.62),
    mkItem('Local Special Cuisine', profile.specialDish, 1.38),
    mkItem('Tea / Snacks', profile.teaSnackDish, 0.38),
  ];

  // Weighted average across main meals & local food/tea
  const computedAvgMeal = Math.round(
    (items[0].perServingInr +
      items[1].perServingInr +
      items[2].perServingInr +
      items[3].perServingInr * 0.5 +
      items[5].perServingInr * 0.5) /
      3.5
  );

  const averageMealCostInr =
    manualAverageMealInr !== null &&
    manualAverageMealInr !== undefined &&
    manualAverageMealInr >= 0
      ? Math.round(manualAverageMealInr)
      : computedAvgMeal;

  // Formula explicitly required:
  // Food Cost = Average Meal Cost × Meals Per Day × Number of Days × Number of Students
  const totalGroupInr =
    averageMealCostInr * safeMeals * safeDays * safeStudents;
  const dailyPerStudentInr = averageMealCostInr * safeMeals;

  return {
    tier,
    cuisineLabel: profile.cuisineLabel,
    averageMealCostInr,
    mealsPerDay: safeMeals,
    dailyPerStudentInr,
    totalGroupInr,
    minTotalGroupInr: Math.round(totalGroupInr * 0.8),
    maxTotalGroupInr: Math.round(totalGroupInr * 1.28),
    items,
    formulaText: `₹${averageMealCostInr.toLocaleString('en-IN')} avg meal × ${safeMeals} meals/day × ${safeDays} days × ${safeStudents} ${
      safeStudents === 1 ? 'student' : 'students'
    }`,
  };
}

export function getAccommodationOptions(
  dest: IndiaDestination
): AccommodationOptionEstimate[] {
  const { index: costIdx } = getDestinationCostIndex(dest);
  const baseStayNight = Number(dest.budget?.stayPerNightInr) || 450;
  const hostelBed = Math.max(
    280,
    Math.round(baseStayNight * (0.9 + (costIdx - 1) * 0.35))
  );

  const mkOpt = (
    category: AccommodationCategory,
    unitLabel: 'bed' | 'room',
    rate: number,
    note: string
  ): AccommodationOptionEstimate => ({
    category,
    unitLabel,
    baseRatePerNightInr: rate,
    minRateInr: Math.round(rate * 0.8),
    maxRateInr: Math.round(rate * 1.32),
    note,
  });

  return [
    mkOpt(
      'Hostel',
      'bed',
      hostelBed,
      'Student bunk dorms & backpacker hostels (per bed/night)'
    ),
    mkOpt(
      'Guesthouse',
      'room',
      Math.round(hostelBed * 2.1),
      'Verified family-run / PWD / dharamshala guesthouse rooms'
    ),
    mkOpt(
      'Homestay',
      'room',
      Math.round(hostelBed * 2.35),
      `Local host stays with regional hospitality in ${dest.district}`
    ),
    mkOpt(
      'Budget Hotel',
      'room',
      Math.round(hostelBed * 2.65),
      'Clean non-AC/AC budget private rooms near transit hubs'
    ),
    mkOpt(
      'Standard Hotel',
      'room',
      Math.round(hostelBed * 4.4),
      '3-star standard AC rooms with Wi-Fi & breakfast options'
    ),
    mkOpt(
      'Premium Hotel',
      'room',
      Math.round(hostelBed * 8.2),
      'Boutique / 4-star+ hotels and scenic resorts'
    ),
  ];
}

export function computeAccommodationSummary(
  dest: IndiaDestination,
  nights: number,
  students: number,
  category: AccommodationCategory,
  sharingMode: RoomSharingMode,
  manualStayRateInr?: number | null
) {
  const safeNights = Math.max(0, nights);
  const safeStudents = Math.max(1, students);
  const allOptions = getAccommodationOptions(dest);
  const chosen =
    allOptions.find((o) => o.category === category) || allOptions[0];

  const effectiveSharing: RoomSharingMode =
    category === 'Hostel' ? 'dorm' : sharingMode === 'dorm' ? 'twin' : sharingMode;

  const capacityMap: Record<RoomSharingMode, number> = {
    dorm: 1,
    single: 1,
    twin: 2,
    triple: 3,
    quad: 4,
  };
  const cap = capacityMap[effectiveSharing];
  const unitsNeeded = Math.ceil(safeStudents / cap);

  // Quad/triple rooms often carry a modest extra-mattress factor (~15% for triple, ~25% for quad)
  const extraBedFactor =
    effectiveSharing === 'triple' ? 1.15 : effectiveSharing === 'quad' ? 1.28 : 1;

  const computedRate = Math.round(chosen.baseRatePerNightInr * extraBedFactor);
  const ratePerUnitNightInr =
    manualStayRateInr !== null &&
    manualStayRateInr !== undefined &&
    manualStayRateInr >= 0
      ? Math.round(manualStayRateInr)
      : computedRate;

  const totalGroupInr = ratePerUnitNightInr * unitsNeeded * safeNights;

  return {
    category,
    allOptions,
    sharingMode: effectiveSharing,
    unitsNeeded,
    unitLabel: chosen.unitLabel,
    ratePerUnitNightInr,
    nights: safeNights,
    totalGroupInr,
    minTotalGroupInr: Math.round(totalGroupInr * 0.82),
    maxTotalGroupInr: Math.round(totalGroupInr * 1.3),
  };
}

function getDateAdvanceFactor(travelDate: string): {
  daysOut: number;
  flightFactor: number;
  note: string;
} {
  if (!travelDate) {
    return { daysOut: 30, flightFactor: 1.0, note: 'Standard advance window' };
  }
  const target = new Date(`${travelDate}T00:00:00`);
  const now = new Date();
  const diffDays = Math.round(
    (target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
  );
  if (!Number.isFinite(diffDays)) {
    return { daysOut: 30, flightFactor: 1.0, note: 'Standard advance window' };
  }
  if (diffDays <= 5) {
    return {
      daysOut: diffDays,
      flightFactor: 1.42,
      note: 'Last-minute travel window (higher spot airfare)',
    };
  }
  if (diffDays <= 14) {
    return {
      daysOut: diffDays,
      flightFactor: 1.18,
      note: 'Short-notice (<14 days) travel window',
    };
  }
  if (diffDays >= 45) {
    return {
      daysOut: diffDays,
      flightFactor: 0.9,
      note: 'Early-bird advance booking window (45+ days)',
    };
  }
  return {
    daysOut: diffDays,
    flightFactor: 1.0,
    note: 'Standard 15–44 day advance booking window',
  };
}

/**
 * Indian Railways telescopic distance-slab fare estimator (per one-way passenger leg).
 * Uses published IRCTC slab characteristics + reservation fee + superfast surcharge + 5% AC GST.
 */
function estimateTrainOneWayFare(
  railKm: number,
  trainClass: TrainClass,
  trainType: TrainType
): {
  baseFare: number;
  reservationFee: number;
  superfastCharge: number;
  gstInr: number;
  totalOneWay: number;
  effectiveClassNote: string;
} {
  const dist = Math.max(50, railKm);

  const perKmRate: Record<TrainClass, number> = {
    'General / Unreserved': 0.28,
    'Second Sitting (2S)': 0.34,
    'Sleeper (SL)': 0.52,
    'AC Chair Car (CC)': 1.28,
    'AC 3 Tier (3A)': 1.38,
    'AC 2 Tier (2A)': 1.98,
    'AC First Class (1A)': 3.25,
  };

  const minFloor: Record<TrainClass, number> = {
    'General / Unreserved': 30,
    'Second Sitting (2S)': 55,
    'Sleeper (SL)': 145,
    'AC Chair Car (CC)': 265,
    'AC 3 Tier (3A)': 505,
    'AC 2 Tier (2A)': 710,
    'AC First Class (1A)': 1180,
  };

  const reservationByClass: Record<TrainClass, number> = {
    'General / Unreserved': 0,
    'Second Sitting (2S)': 15,
    'Sleeper (SL)': 20,
    'AC Chair Car (CC)': 40,
    'AC 3 Tier (3A)': 40,
    'AC 2 Tier (2A)': 50,
    'AC First Class (1A)': 60,
  };

  const superfastByClass: Record<TrainClass, number> = {
    'General / Unreserved': 15,
    'Second Sitting (2S)': 15,
    'Sleeper (SL)': 30,
    'AC Chair Car (CC)': 45,
    'AC 3 Tier (3A)': 45,
    'AC 2 Tier (2A)': 45,
    'AC First Class (1A)': 75,
  };

  // Telescopic tapering discount for long-distance rail (>600 km)
  const effectiveDist =
    dist <= 600
      ? dist
      : dist <= 1400
        ? 600 + (dist - 600) * 0.86
        : 600 + 800 * 0.86 + (dist - 1400) * 0.74;

  let baseFare = Math.max(
    minFloor[trainClass],
    Math.round(effectiveDist * perKmRate[trainClass])
  );

  let effectiveClassNote = `${trainClass} (${trainType})`;
  let superfastCharge = 0;

  if (trainType === 'Superfast Express') {
    superfastCharge = superfastByClass[trainClass];
  } else if (trainType === 'Rajdhani / Shatabdi / Vande Bharat') {
    if (
      trainClass === 'General / Unreserved' ||
      trainClass === 'Sleeper (SL)' ||
      trainClass === 'Second Sitting (2S)'
    ) {
      effectiveClassNote = `${trainClass} (Non-AC class operates on Mail/Superfast trains; estimated with Superfast Mail rate)`;
      superfastCharge = superfastByClass[trainClass];
    } else {
      // Premium train dynamic + catering slab
      baseFare = Math.round(baseFare * 1.38) + 120;
      superfastCharge = superfastByClass[trainClass];
    }
  }

  const reservationFee = reservationByClass[trainClass];
  const isAc =
    trainClass === 'AC 3 Tier (3A)' ||
    trainClass === 'AC 2 Tier (2A)' ||
    trainClass === 'AC First Class (1A)' ||
    trainClass === 'AC Chair Car (CC)';
  const subtotal = baseFare + reservationFee + superfastCharge;
  const gstInr = isAc ? Math.round(subtotal * 0.05) : 0;

  return {
    baseFare,
    reservationFee,
    superfastCharge,
    gstInr,
    totalOneWay: subtotal + gstInr,
    effectiveClassNote,
  };
}

export function calculateSmartBudget(
  dest: IndiaDestination,
  inputs: SmartBudgetInputs,
  externalRouteKm?: number | null,
  externalRouteSource?: 'google-routes' | 'haversine-corridor'
): SmartBudgetResult {
  const days = Math.max(1, Math.min(15, Math.round(inputs.days || 2)));
  const nights = Math.max(0, days - 1);
  const students = Math.max(1, Math.min(30, Math.round(inputs.students || 1)));

  const cityObj = STARTING_CITIES.find((c) => c.id === inputs.originCityId);
  const originLat = inputs.originLat ?? cityObj?.lat ?? 28.6139;
  const originLon = inputs.originLon ?? cityObj?.lon ?? 77.209;
  const originLabel =
    inputs.originLabel ||
    (cityObj ? `${cityObj.name}, ${cityObj.state}` : 'New Delhi, Delhi');

  const originHub = resolveOriginTransitHub(
    inputs.originCityId,
    originLat,
    originLon,
    originLabel
  );
  const destHub = resolveDestinationTransitHub(dest);

  const effectiveOriginStation =
    inputs.originStationOverride?.trim() ||
    `${originHub.stationName} (${originHub.stationCode})`;
  const effectiveDestStation =
    inputs.destStationOverride?.trim() ||
    `${destHub.stationName} (${destHub.stationCode})`;

  const straightLineKm = haversineDistanceKm(
    originLat,
    originLon,
    dest.lat,
    dest.lon
  );

  const isIslandDest = ISLAND_STATES.has(dest.state);
  const isHillDest = isHillOrNortheast(dest);
  const roadMultiplier = isIslandDest ? 1.0 : isHillDest ? 1.42 : 1.24;
  const railMultiplier = isIslandDest ? 1.0 : isHillDest ? 1.32 : 1.22;

  const fallbackRouteKm =
    straightLineKm <= 5 ? 10 : Math.round(straightLineKm * roadMultiplier);
  const routeDistanceKm =
    externalRouteKm && externalRouteKm > 0 ? externalRouteKm : fallbackRouteKm;
  const routeDistanceSource: SmartBudgetResult['routeDistanceSource'] =
    straightLineKm <= 5
      ? 'local-only'
      : externalRouteSource || 'haversine-corridor';

  const dateAdv = getDateAdvanceFactor(inputs.travelDate);

  // 1. ROUND-TRIP TRANSPORT CALCULATION
  let computedRoundTripPerPerson = 0;
  let computedRoundTripGroup = 0;
  let minRoundTripGroup = 0;
  let maxRoundTripGroup = 0;
  let transportAvailable = true;
  let availabilityNote = destHub.note;
  let selectedClassOrCategory = '';
  const transportDetails: Array<{ label: string; value: string }> = [];
  let fuelInfo: SmartBudgetResult['transportSummary']['fuelInfo'] | undefined;

  if (inputs.transportMode === 'Train') {
    selectedClassOrCategory = `${inputs.trainClass} · ${inputs.trainType}`;
    const railKm = Math.max(50, Math.round(straightLineKm * railMultiplier));
    const oneWay = estimateTrainOneWayFare(
      railKm,
      inputs.trainClass,
      inputs.trainType
    );

    if (!destHub.railAccessible) {
      transportAvailable = false;
      availabilityNote = `No direct Indian Railways line reaches ${dest.name}, ${dest.state}. Showing indicative rail + sea/air-connector budget or switch to Flight.`;
      // Fallback rail to port/gateway + connector
      computedRoundTripPerPerson = oneWay.totalOneWay * 2 + (isIslandDest ? 6500 : 2800);
    } else {
      // Include modest last-mile railhead transfer if hub note mentions distance
      const lastMileTransfer =
        destHub.stationName.includes('~') || isHillDest ? 240 : 0;
      computedRoundTripPerPerson = oneWay.totalOneWay * 2 + lastMileTransfer;
    }

    computedRoundTripGroup = computedRoundTripPerPerson * students;
    minRoundTripGroup = Math.round(computedRoundTripGroup * 0.9);
    maxRoundTripGroup = Math.round(computedRoundTripGroup * 1.25);

    transportDetails.push(
      { label: 'Origin Station', value: effectiveOriginStation },
      { label: 'Destination Station', value: effectiveDestStation },
      {
        label: 'Est. Rail Distance (1-way)',
        value: `${railKm.toLocaleString('en-IN')} km`,
      },
      {
        label: 'Base + Res. + SF + GST (1-way)',
        value: `₹${oneWay.baseFare} + ₹${oneWay.reservationFee} + ₹${oneWay.superfastCharge} + ₹${oneWay.gstInr}`,
      },
      { label: 'Class / Train Type', value: oneWay.effectiveClassNote }
    );
  } else if (inputs.transportMode === 'Bus') {
    selectedClassOrCategory = inputs.busCategory;
    const busRatePerKm: Record<BusCategory, number> = {
      Ordinary: 0.95,
      Express: 1.25,
      Deluxe: 1.55,
      'AC Seater': 1.95,
      'AC Sleeper': 2.45,
      Volvo: 2.85,
    };
    const busFloorOneWay: Record<BusCategory, number> = {
      Ordinary: 90,
      Express: 130,
      Deluxe: 180,
      'AC Seater': 280,
      'AC Sleeper': 420,
      Volvo: 520,
    };
    const terrainFactor = isHillDest ? 1.18 : 1.0;

    if (!destHub.busAccessible && isIslandDest) {
      transportAvailable = false;
      availabilityNote = `Intercity mainland buses cannot cross sea routes to ${dest.state}. Switch to Flight for accurate airfare.`;
      computedRoundTripPerPerson = 9500;
    } else {
      const oneWayBus = Math.max(
        busFloorOneWay[inputs.busCategory],
        Math.round(routeDistanceKm * busRatePerKm[inputs.busCategory] * terrainFactor)
      );
      computedRoundTripPerPerson = oneWayBus * 2;
      availabilityNote = isHillDest
        ? `Includes hilly-terrain SRTC / coach surcharge (${routeDistanceKm} km road corridor)`
        : `Estimated SRTC / intercity bus corridor (${routeDistanceKm} km one-way)`;
    }

    computedRoundTripGroup = computedRoundTripPerPerson * students;
    minRoundTripGroup = Math.round(computedRoundTripGroup * 0.85);
    maxRoundTripGroup = Math.round(computedRoundTripGroup * 1.25);

    transportDetails.push(
      { label: 'Road Corridor (1-way)', value: `${routeDistanceKm} km` },
      { label: 'Bus Category', value: inputs.busCategory },
      { label: 'Per-Student Round Trip', value: `₹${computedRoundTripPerPerson.toLocaleString('en-IN')}` }
    );
  } else if (inputs.transportMode === 'Flight') {
    selectedClassOrCategory = inputs.flightClass;
    const airKm = Math.max(180, straightLineKm);
    const cabinMultiplier: Record<FlightClass, number> = {
      Economy: 1.0,
      'Premium Economy': 1.58,
      'Business Class': 2.85,
    };
    // Indicative domestic return airfare model (no live GDS API key configured)
    const baseOneWayAir =
      (2200 + airKm * 3.15) *
      (isIslandDest || dest.region === 'Northeast' || dest.state === 'Ladakh'
        ? 1.18
        : 1.0) *
      dateAdv.flightFactor *
      cabinMultiplier[inputs.flightClass];

    const airportTransferRoundTrip =
      destHub.airportName.toLowerCase().includes(dest.name.toLowerCase())
        ? 450
        : 950;

    computedRoundTripPerPerson =
      Math.round((baseOneWayAir * 2) / 50) * 50 + airportTransferRoundTrip;
    computedRoundTripGroup = computedRoundTripPerPerson * students;
    minRoundTripGroup = Math.round(computedRoundTripGroup * 0.78);
    maxRoundTripGroup = Math.round(computedRoundTripGroup * 1.45);
    availabilityNote = `Indicative return airfare estimate (${dateAdv.note}; live airline GDS API not connected). Includes ~₹${airportTransferRoundTrip} airport transfer.`;

    transportDetails.push(
      {
        label: 'Origin Airport',
        value: `${originHub.airportName} (${originHub.airportCode})`,
      },
      {
        label: 'Destination Airport',
        value: `${destHub.airportName} (${destHub.airportCode})`,
      },
      { label: 'Air Distance (1-way)', value: `${airKm} km` },
      { label: 'Booking Window', value: dateAdv.note }
    );
  } else {
    // Car / Taxi
    selectedClassOrCategory = inputs.carType;
    const roundTripRoadKm = Math.max(20, routeDistanceKm * 2);

    if (isIslandDest) {
      transportAvailable = false;
      availabilityNote = `Direct mainland road drive is unavailable for ${dest.state} islands. Select Flight or local island Taxi.`;
    }

    if (inputs.carType === 'Shared Taxi') {
      const perSeatOneWay = Math.max(
        180,
        Math.round(routeDistanceKm * (isHillDest ? 2.45 : 1.75))
      );
      computedRoundTripPerPerson = perSeatOneWay * 2;
      computedRoundTripGroup = computedRoundTripPerPerson * students;
      minRoundTripGroup = Math.round(computedRoundTripGroup * 0.85);
      maxRoundTripGroup = Math.round(computedRoundTripGroup * 1.25);

      const estLitres = Number((roundTripRoadKm / 12).toFixed(1));
      fuelInfo = {
        roundTripRoadKm,
        mileageKmPerLitre: 12,
        fuelLitres: estLitres,
        fuelCostInr: Math.round(estLitres * 96),
        tollAndDriverInr: Math.round(routeDistanceKm * 1.8),
        vehiclesNeeded: Math.ceil(students / 7),
      };
    } else {
      const specs: Record<
        Exclude<CarType, 'Shared Taxi'>,
        { mileage: number; seatCap: number; fuelRate: number; wearAndDriverPerKm: number }
      > = {
        Hatchback: { mileage: 18, seatCap: 4, fuelRate: 96, wearAndDriverPerKm: 4.5 },
        Sedan: { mileage: 16, seatCap: 4, fuelRate: 96, wearAndDriverPerKm: 5.5 },
        SUV: { mileage: 12, seatCap: 6, fuelRate: 94, wearAndDriverPerKm: 7.2 },
      };
      const sp = specs[inputs.carType];
      const vehiclesNeeded = Math.ceil(students / sp.seatCap);
      const fuelLitresPerCar = roundTripRoadKm / sp.mileage;
      const totalFuelLitres = Number((fuelLitresPerCar * vehiclesNeeded).toFixed(1));
      const fuelCostInr = Math.round(totalFuelLitres * sp.fuelRate);
      const tollInr = isIslandDest ? 0 : Math.round(roundTripRoadKm * 1.45) * vehiclesNeeded;
      const driverAllowance = Math.max(1, days) * 400 * vehiclesNeeded;
      const maintenanceAndAllow =
        Math.round(roundTripRoadKm * sp.wearAndDriverPerKm * vehiclesNeeded) +
        tollInr +
        driverAllowance;

      computedRoundTripGroup = fuelCostInr + maintenanceAndAllow;
      computedRoundTripPerPerson = Math.round(computedRoundTripGroup / students);
      minRoundTripGroup = Math.round(computedRoundTripGroup * 0.88);
      maxRoundTripGroup = Math.round(computedRoundTripGroup * 1.22);

      fuelInfo = {
        roundTripRoadKm,
        mileageKmPerLitre: sp.mileage,
        fuelLitres: totalFuelLitres,
        fuelCostInr,
        tollAndDriverInr: maintenanceAndAllow,
        vehiclesNeeded,
      };
    }

    transportDetails.push(
      { label: 'Round-Trip Road Distance', value: `${roundTripRoadKm.toLocaleString('en-IN')} km` },
      { label: 'Vehicle Category', value: inputs.carType },
      {
        label: 'Vehicles Required',
        value: `${fuelInfo.vehiclesNeeded} (${inputs.carType})`,
      }
    );
  }

  // Apply manual override if provided for round-trip transport (per person)
  const hasManualRoundTrip =
    inputs.overrides.roundTripPerPersonInr !== null &&
    inputs.overrides.roundTripPerPersonInr !== undefined &&
    inputs.overrides.roundTripPerPersonInr >= 0;
  const finalRoundTripPerPerson = hasManualRoundTrip
    ? Math.round(inputs.overrides.roundTripPerPersonInr!)
    : computedRoundTripPerPerson;
  const finalRoundTripGroup = hasManualRoundTrip
    ? finalRoundTripPerPerson * students
    : computedRoundTripGroup;
  if (hasManualRoundTrip) {
    minRoundTripGroup = finalRoundTripGroup;
    maxRoundTripGroup = finalRoundTripGroup;
  }

  // 2. DESTINATION-BASED LOCAL TRANSPORT
  const availableLocalOptions = getAvailableLocalTransport(
    dest,
    days,
    students,
    inputs.localDailyKm
  );
  const selectedLocalOpt =
    availableLocalOptions.find(
      (o) => o.category === inputs.localTransportCategory
    ) || availableLocalOptions[0];

  const hasManualLocal =
    inputs.overrides.localTransportPerDayGroupInr !== null &&
    inputs.overrides.localTransportPerDayGroupInr !== undefined &&
    inputs.overrides.localTransportPerDayGroupInr >= 0;
  const localDailyGroupInr = hasManualLocal
    ? Math.round(inputs.overrides.localTransportPerDayGroupInr!)
    : selectedLocalOpt.dailyEstimateForGroupInr;
  const localTotalGroupInr = localDailyGroupInr * days;
  const localMinGroupInr = hasManualLocal
    ? localTotalGroupInr
    : selectedLocalOpt.minDailyPerPersonInr * students * days;
  const localMaxGroupInr = hasManualLocal
    ? localTotalGroupInr
    : selectedLocalOpt.maxDailyPerPersonInr * students * days;

  // 3. SMART LOCAL FOOD ESTIMATOR
  const foodSummary = computeFoodSummary(
    dest,
    days,
    students,
    inputs.foodTier,
    inputs.mealsPerDay,
    inputs.overrides.averageMealCostInr
  );

  // 4. SMART ACCOMMODATION ESTIMATOR
  const accommodationSummary = computeAccommodationSummary(
    dest,
    nights,
    students,
    inputs.accommodationCategory,
    inputs.roomSharing,
    inputs.overrides.stayRatePerNightInr
  );

  // 5. SIGHTSEEING & ENTRY FEES
  const baseEntryPerVisit = Number(dest.budget?.entryFeeInr) || 0;
  const sightseeingDaysFactor = Math.min(days, 3);
  const discountMultiplier = inputs.studentIdDiscount ? 0.6 : 1.0;
  const permitNote =
    dest.state === 'Nagaland' ||
    dest.state === 'Arunachal Pradesh' ||
    dest.state === 'Mizoram' ||
    dest.state === 'Manipur'
      ? ' (Note: Inner Line Permit ~₹100–₹200 applies for out-of-state visitors)'
      : '';
  const computedEntryPerPerson = Math.round(
    baseEntryPerVisit * sightseeingDaysFactor * discountMultiplier
  );

  const hasManualEntry =
    inputs.overrides.sightseeingEntryPerPersonInr !== null &&
    inputs.overrides.sightseeingEntryPerPersonInr !== undefined &&
    inputs.overrides.sightseeingEntryPerPersonInr >= 0;
  const entryPerPersonInr = hasManualEntry
    ? Math.round(inputs.overrides.sightseeingEntryPerPersonInr!)
    : computedEntryPerPerson;
  const entryTotalGroupInr = entryPerPersonInr * students;
  const entryMinGroupInr = hasManualEntry
    ? entryTotalGroupInr
    : Math.round(entryTotalGroupInr * 0.8);
  const entryMaxGroupInr = hasManualEntry
    ? entryTotalGroupInr
    : Math.round(entryTotalGroupInr * 1.25);

  // 6. AUTOMATIC LIVE BREAKDOWN + 10% EMERGENCY RESERVE
  const subtotalGroup =
    finalRoundTripGroup +
    localTotalGroupInr +
    accommodationSummary.totalGroupInr +
    foodSummary.totalGroupInr +
    entryTotalGroupInr;

  const emergencyReserveInr = Math.max(100 * students, Math.round(subtotalGroup * 0.1));
  const groupTotalInr = subtotalGroup + emergencyReserveInr;
  const perPersonTotalInr = Math.round(groupTotalInr / students);

  const minSubtotal =
    minRoundTripGroup +
    localMinGroupInr +
    accommodationSummary.minTotalGroupInr +
    foodSummary.minTotalGroupInr +
    entryMinGroupInr;
  const maxSubtotal =
    maxRoundTripGroup +
    localMaxGroupInr +
    accommodationSummary.maxTotalGroupInr +
    foodSummary.maxTotalGroupInr +
    entryMaxGroupInr;

  const minGroupTotalInr = minSubtotal + Math.round(minSubtotal * 0.1);
  const maxGroupTotalInr = maxSubtotal + Math.round(maxSubtotal * 0.1);

  const isManualOverrideActive = Boolean(
    hasManualRoundTrip ||
      hasManualLocal ||
      (inputs.overrides.averageMealCostInr !== null &&
        inputs.overrides.averageMealCostInr !== undefined) ||
      (inputs.overrides.stayRatePerNightInr !== null &&
        inputs.overrides.stayRatePerNightInr !== undefined) ||
      hasManualEntry
  );

  const dataSources = [
    routeDistanceSource === 'google-routes'
      ? 'Google Maps Routes API distance'
      : 'Haversine + terrain corridor distance model',
    inputs.transportMode === 'Train'
      ? 'Indian Railways / IRCTC telescopic slab model'
      : inputs.transportMode === 'Bus'
        ? 'State RTC & intercity coach tariff model'
        : inputs.transportMode === 'Flight'
          ? 'Indicative domestic airfare model (no live GDS)'
          : 'Fuel mileage (₹96/L) + NHAI toll estimator',
    `${dest.name} (${dest.state}) destination food, stay & local transit dataset`,
  ];

  return {
    originLabel,
    originHub,
    destinationHub: destHub,
    straightLineKm,
    routeDistanceKm,
    routeDistanceSource,
    transportSummary: {
      mode: inputs.transportMode,
      selectedClassOrCategory,
      available: transportAvailable,
      availabilityNote,
      roundTripGroupInr: finalRoundTripGroup,
      roundTripPerPersonInr: finalRoundTripPerPerson,
      minRoundTripGroupInr: minRoundTripGroup,
      maxRoundTripGroupInr: maxRoundTripGroup,
      details: transportDetails,
      fuelInfo,
    },
    localTransportSummary: {
      availableOptions: availableLocalOptions,
      selectedOption: selectedLocalOpt,
      dailyGroupInr: localDailyGroupInr,
      totalGroupInr: localTotalGroupInr,
      minTotalGroupInr: localMinGroupInr,
      maxTotalGroupInr: localMaxGroupInr,
      dailyPerPersonInr: Math.round(localDailyGroupInr / students),
    },
    foodSummary,
    accommodationSummary,
    sightseeingSummary: {
      perPersonInr: entryPerPersonInr,
      totalGroupInr: entryTotalGroupInr,
      minTotalGroupInr: entryMinGroupInr,
      maxTotalGroupInr: entryMaxGroupInr,
      note: `${dest.budget?.entryFeeNote || 'Verify local entry fees'}${permitNote}`,
      studentDiscountApplied: inputs.studentIdDiscount,
    },
    breakdown: {
      roundTripTransportInr: finalRoundTripGroup,
      localTransportInr: localTotalGroupInr,
      accommodationInr: accommodationSummary.totalGroupInr,
      foodAndBeveragesInr: foodSummary.totalGroupInr,
      sightseeingAndEntryInr: entryTotalGroupInr,
      emergencyReserveInr,
      groupTotalInr,
      perPersonTotalInr,
      minGroupTotalInr,
      maxGroupTotalInr,
      minPerPersonInr: Math.round(minGroupTotalInr / students),
      maxPerPersonInr: Math.round(maxGroupTotalInr / students),
    },
    isManualOverrideActive,
    lastUpdatedDate: dest.lastVerifiedDate || DATASET_LAST_UPDATED,
    dataSources,
  };
}
