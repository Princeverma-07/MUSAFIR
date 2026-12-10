export type DestinationRegion =
  | 'All'
  | 'Indian Wonders & Temples'
  | 'Mountains'
  | 'Tropical & Coastal'
  | 'Iconic Cities';

export type IndiaRegion =
  | 'All'
  | 'North'
  | 'South'
  | 'East'
  | 'West'
  | 'Central'
  | 'Northeast';

export type IndiaCategory =
  | 'All'
  | 'Mountains'
  | 'Beaches'
  | 'Waterfalls'
  | 'Lakes'
  | 'Forts'
  | 'Heritage'
  | 'Temples'
  | 'Wildlife'
  | 'Adventure'
  | 'Spiritual'
  | 'Hidden Gems';

export type VerificationStatus = 'Verified' | 'Needs Review' | 'Unverified';

export type BudgetTier =
  | 'all'
  | 'under-500'
  | '500-1000'
  | '1000-2000'
  | '2000-3500'
  | '3500-5000'
  | 'custom';

export type TravelMode =
  | 'Train'
  | 'Bus'
  | 'Shared transport'
  | 'Local public transport'
  | 'Walking';

export type SortOption =
  | 'best-match'
  | 'cheapest'
  | 'shortest-distance'
  | 'most-popular';

export interface PlacePhoto {
  id: string;
  title: string;
  imageUrl: string;
  description: string;
}

export interface MusafirDestination {
  id: string;
  name: string;
  country: string;
  regionCategory: Exclude<DestinationRegion, 'All'>;
  startingPriceInr: number;
  bestSeason: string;
  idealDuration: string;
  imageUrl: string;
  tagline: string;
  easyDescription: string;
  highlights: string[];
  gallery: PlacePhoto[];
}

export interface CommonsPhoto {
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
  thumbUrl: string;
  photographer: string;
  sourceUrl: string;
  license: string;
}

export interface TransportOption {
  mode: TravelMode;
  note: string;
}

export interface DestinationBudget {
  stayPerNightInr: number;
  foodPerDayInr: number;
  localTransportPerDayInr: number;
  entryFeeInr: number;
  entryFeeNote: string;
  estimatedDailyStudentCostInr: number;
  isEstimate: boolean;
}

export interface StudentBudgetBreakdown {
  roundTripTransportInr: number;
  stayTotalInr: number;
  foodTotalInr: number;
  localTransportTotalInr: number;
  sightseeingEntryInr: number;
  emergencyReserveInr: number;
  groupTotalInr: number;
  perPersonTotalInr: number;
  nights: number;
  days: number;
  travelers: number;
  isEstimate: boolean;
}

export type PrimaryTransportMode = 'Train' | 'Bus' | 'Flight' | 'Car / Taxi';

export type TrainClass =
  | 'General / Unreserved'
  | 'Sleeper (SL)'
  | 'AC 3 Tier (3A)'
  | 'AC 2 Tier (2A)'
  | 'AC First Class (1A)'
  | 'AC Chair Car (CC)'
  | 'Second Sitting (2S)';

export type TrainType =
  | 'Mail / Express'
  | 'Superfast Express'
  | 'Rajdhani / Shatabdi / Vande Bharat';

export type BusCategory =
  | 'Ordinary'
  | 'Express'
  | 'AC Seater'
  | 'AC Sleeper'
  | 'Volvo'
  | 'Deluxe';

export type FlightClass = 'Economy' | 'Premium Economy' | 'Business Class';

export type CarType = 'Hatchback' | 'Sedan' | 'SUV' | 'Shared Taxi';

export type LocalTransportCategory =
  | 'Auto Rickshaw'
  | 'E-Rickshaw'
  | 'Local Bus'
  | 'Metro'
  | 'Bike Rental'
  | 'Scooty Rental'
  | 'Taxi / Cab'
  | 'Shared Jeep';

export type FoodBudgetTier = 'Budget Food' | 'Standard Food' | 'Premium Food';

export type AccommodationCategory =
  | 'Hostel'
  | 'Budget Hotel'
  | 'Standard Hotel'
  | 'Premium Hotel'
  | 'Homestay'
  | 'Guesthouse';

export type RoomSharingMode = 'dorm' | 'single' | 'twin' | 'triple' | 'quad';

export interface TransitHubInfo {
  stationName: string;
  stationCode: string;
  airportName: string;
  airportCode: string;
  railAccessible: boolean;
  busAccessible: boolean;
  note: string;
}

export interface LocalTransportOptionMeta {
  category: LocalTransportCategory;
  note: string;
  pricingUnit: 'per-seat' | 'per-vehicle';
  maxPassengersPerUnit: number;
  minDailyPerPersonInr: number;
  maxDailyPerPersonInr: number;
  dailyEstimateForGroupInr: number;
  totalEstimateForGroupInr: number;
}

export interface FoodMealItemEstimate {
  slot:
    | 'Breakfast'
    | 'Lunch'
    | 'Dinner'
    | 'Street Food'
    | 'Local Special Cuisine'
    | 'Tea / Snacks';
  dishHighlight: string;
  perServingInr: number;
  minInr: number;
  maxInr: number;
}

export interface AccommodationOptionEstimate {
  category: AccommodationCategory;
  unitLabel: 'bed' | 'room';
  baseRatePerNightInr: number;
  minRateInr: number;
  maxRateInr: number;
  note: string;
}

export interface ManualPriceOverrides {
  roundTripPerPersonInr?: number | null;
  localTransportPerDayGroupInr?: number | null;
  averageMealCostInr?: number | null;
  stayRatePerNightInr?: number | null;
  sightseeingEntryPerPersonInr?: number | null;
}

export interface SmartBudgetInputs {
  originCityId: string;
  originLat?: number | null;
  originLon?: number | null;
  originLabel?: string;
  originStationOverride?: string;
  destStationOverride?: string;
  travelDate: string;
  days: number;
  students: number;
  transportMode: PrimaryTransportMode;
  trainClass: TrainClass;
  trainType: TrainType;
  busCategory: BusCategory;
  flightClass: FlightClass;
  carType: CarType;
  localTransportCategory: LocalTransportCategory;
  localDailyKm: number;
  foodTier: FoodBudgetTier;
  mealsPerDay: number;
  accommodationCategory: AccommodationCategory;
  roomSharing: RoomSharingMode;
  studentIdDiscount: boolean;
  overrides: ManualPriceOverrides;
}

export interface SmartBudgetResult {
  originLabel: string;
  originHub: TransitHubInfo;
  destinationHub: TransitHubInfo;
  straightLineKm: number | null;
  routeDistanceKm: number | null;
  routeDistanceSource: 'google-routes' | 'haversine-corridor' | 'local-only';
  transportSummary: {
    mode: PrimaryTransportMode;
    selectedClassOrCategory: string;
    available: boolean;
    availabilityNote: string;
    roundTripGroupInr: number;
    roundTripPerPersonInr: number;
    minRoundTripGroupInr: number;
    maxRoundTripGroupInr: number;
    details: Array<{ label: string; value: string }>;
    fuelInfo?: {
      roundTripRoadKm: number;
      mileageKmPerLitre: number;
      fuelLitres: number;
      fuelCostInr: number;
      tollAndDriverInr: number;
      vehiclesNeeded: number;
    };
  };
  localTransportSummary: {
    availableOptions: LocalTransportOptionMeta[];
    selectedOption: LocalTransportOptionMeta;
    dailyGroupInr: number;
    totalGroupInr: number;
    minTotalGroupInr: number;
    maxTotalGroupInr: number;
    dailyPerPersonInr: number;
  };
  foodSummary: {
    tier: FoodBudgetTier;
    cuisineLabel: string;
    averageMealCostInr: number;
    mealsPerDay: number;
    dailyPerStudentInr: number;
    totalGroupInr: number;
    minTotalGroupInr: number;
    maxTotalGroupInr: number;
    items: FoodMealItemEstimate[];
    formulaText: string;
  };
  accommodationSummary: {
    category: AccommodationCategory;
    allOptions: AccommodationOptionEstimate[];
    sharingMode: RoomSharingMode;
    unitsNeeded: number;
    unitLabel: 'bed' | 'room';
    ratePerUnitNightInr: number;
    nights: number;
    totalGroupInr: number;
    minTotalGroupInr: number;
    maxTotalGroupInr: number;
  };
  sightseeingSummary: {
    perPersonInr: number;
    totalGroupInr: number;
    minTotalGroupInr: number;
    maxTotalGroupInr: number;
    note: string;
    studentDiscountApplied: boolean;
  };
  breakdown: {
    roundTripTransportInr: number;
    localTransportInr: number;
    accommodationInr: number;
    foodAndBeveragesInr: number;
    sightseeingAndEntryInr: number;
    emergencyReserveInr: number;
    groupTotalInr: number;
    perPersonTotalInr: number;
    minGroupTotalInr: number;
    maxGroupTotalInr: number;
    minPerPersonInr: number;
    maxPerPersonInr: number;
  };
  isManualOverrideActive: boolean;
  lastUpdatedDate: string;
  dataSources: string[];
}

export interface IndiaDestination {
  id: string;
  slug: string;
  name: string;
  state: string;
  district: string;
  region: Exclude<IndiaRegion, 'All'>;
  category: Exclude<IndiaCategory, 'All'>;
  tags: string[];
  lat: number;
  lon: number;
  description: string;
  whyFamous: string;
  historySpeciality: string;
  thingsToDo: string[];
  suggestedItinerary: string[];
  bestSeason: string;
  weatherNotes: string;
  idealDuration: string;
  recommendedDays: number;
  nearbyAttractions: string[];
  budget: DestinationBudget;
  howToReach: string;
  transportOptions: TransportOption[];
  hostelSuggestions: string[];
  localFood: string[];
  safetyInfo: string;
  accessibilityInfo: string;
  officialTourismUrl: string;
  wikipediaUrl: string | null;
  verificationStatus: VerificationStatus;
  lastVerifiedDate: string | null;
  studentFriendly: boolean;
  weekendTrip: boolean;
  oneDayTrip: boolean;
  groupTrip: boolean;
  popularityScore: number;
  coverPhoto: CommonsPhoto | null;
  gallery: CommonsPhoto[];
  // Optional computed fields returned by search/detail endpoints
  distanceKm?: number | null;
  estimatedBreakdown?: StudentBudgetBreakdown;
}

export interface DestinationsReportStats {
  totalDestinations: number;
  statesAndUTsCovered: number;
  totalPhotographs: number;
  completeGalleries: number;
  partialGalleries: number;
  missingPhotos: number;
  completeDescriptions: number;
  verifiedCount: number;
  needsReviewCount: number;
  unverifiedCount: number;
}

export interface TravelPackage {
  id: string;
  destinationId: string;
  title: string;
  locationLabel: string;
  duration: string;
  days: number;
  pricePerGuestInr: number;
  rating: number;
  reviewCount: number;
  description: string;
  imageUrl: string;
  inclusions: string[];
}

export interface Testimonial {
  id: string;
  name: string;
  location: string;
  tripTaken: string;
  rating: number;
  quote: string;
  avatarUrl: string;
}

export interface BookingRecord {
  id: string;
  destinationName: string;
  packageTitle: string;
  checkIn: string;
  checkOut: string;
  travelers: number;
  totalPriceInr: number;
  guestName: string;
  guestEmail: string;
  createdAt: string;
}

export interface UserSession {
  name: string;
  email: string;
}

export interface StudentFinderState {
  startCity: string;
  budgetTier: BudgetTier;
  customMaxBudget: number;
  days: number;
  travelers: number;
  travelMode: TravelMode;
  season: string;
  category: IndiaCategory;
  maxDistanceKm: number | null;
  weekendTrip: boolean;
  oneDayTrip: boolean;
  groupTrip: boolean;
  sort: SortOption;
}

export interface DestinationMapPoint {
  id: string;
  slug: string;
  name: string;
  state: string;
  district: string;
  region: Exclude<IndiaRegion, 'All'>;
  category: Exclude<IndiaCategory, 'All'>;
  lat: number;
  lon: number;
  verificationStatus: VerificationStatus;
  distanceKm: number | null;
  estimatedDailyStudentCostInr: number;
}
