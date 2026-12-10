import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BedDouble,
  Bus,
  Calculator,
  Calendar,
  Car,
  CheckCircle2,
  Compass,
  ExternalLink,
  Fuel,
  GraduationCap,
  Info,
  MapPin,
  Minus,
  Navigation,
  Plane,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Ticket,
  TrainFront,
  Users,
  Utensils,
} from 'lucide-react';
import { STARTING_CITIES } from '../data/indianCities.ts';
import { ISLAND_STATES } from '../data/indianTransitHubs.ts';
import { formatINR } from '../data/travelData.ts';
import type {
  AccommodationCategory,
  BusCategory,
  CarType,
  FlightClass,
  FoodBudgetTier,
  IndiaDestination,
  LocalTransportCategory,
  ManualPriceOverrides,
  PrimaryTransportMode,
  RoomSharingMode,
  SmartBudgetInputs,
  TrainClass,
  TrainType,
  TravelMode,
} from '../types.ts';
import { fetchRouteDistanceApi } from '../utils/apiClient.ts';
import {
  ACCOMMODATION_CATEGORIES,
  BUS_CATEGORIES,
  calculateSmartBudget,
  CAR_TYPES,
  FLIGHT_CLASSES,
  FOOD_TIERS,
  getAvailableLocalTransport,
  IRCTC_OFFICIAL_FARE_URL,
  isHillOrNortheast,
  TRAIN_CLASSES,
  TRAIN_TYPES,
} from '../utils/smartBudgetEngine.ts';

interface SmartBudgetCalculatorProps {
  destination: IndiaDestination;
  initialOriginCityId: string;
  userLat?: number | null;
  userLon?: number | null;
  originLabel?: string;
  initialDays?: number;
  initialStudents?: number;
  initialTravelMode?: TravelMode;
  initialTravelDate?: string;
  onSyncTripParams?: (params: {
    days: number;
    students: number;
    travelMode: TravelMode;
  }) => void;
  onBudgetChange?: (snapshot: {
    perPersonTotalInr: number;
    groupTotalInr: number;
    days: number;
    nights: number;
    students: number;
    mode: PrimaryTransportMode;
    classOrCategory: string;
    routeDistanceKm: number | null;
  }) => void;
  onReserveWithBudget?: (perPersonTotalInr: number, groupTotalInr: number) => void;
}

type CalculatorSectionTab = 'transport' | 'local' | 'food' | 'stay';

function mapLegacyMode(mode?: TravelMode): PrimaryTransportMode {
  if (mode === 'Bus') return 'Bus';
  if (mode === 'Shared transport') return 'Car / Taxi';
  return 'Train';
}

function mapPrimaryToLegacyMode(mode: PrimaryTransportMode): TravelMode {
  if (mode === 'Bus') return 'Bus';
  if (mode === 'Car / Taxi') return 'Shared transport';
  return 'Train';
}

export const SmartBudgetCalculator: React.FC<SmartBudgetCalculatorProps> = ({
  destination,
  initialOriginCityId,
  userLat,
  userLon,
  originLabel,
  initialDays,
  initialStudents,
  initialTravelMode,
  initialTravelDate,
  onSyncTripParams,
  onBudgetChange,
  onReserveWithBudget,
}) => {
  const defaultTravelDate = useMemo(() => {
    if (initialTravelDate) return initialTravelDate;
    const d = new Date();
    d.setDate(d.getDate() + 21);
    return d.toISOString().slice(0, 10);
  }, [initialTravelDate]);

  const [activeTab, setActiveTab] = useState<CalculatorSectionTab>('transport');
  const [originCityId, setOriginCityId] = useState(initialOriginCityId || 'delhi');
  const [useCustomOriginCoords, setUseCustomOriginCoords] = useState(
    Boolean(userLat !== null && userLat !== undefined && userLon !== null && userLon !== undefined)
  );
  const [travelDate, setTravelDate] = useState(defaultTravelDate);
  const [days, setDays] = useState(
    Math.max(1, Math.min(15, initialDays || destination.recommendedDays || 2))
  );
  const [students, setStudents] = useState(
    Math.max(1, Math.min(30, initialStudents || 2))
  );

  // Round-trip transport state
  const [transportMode, setTransportMode] = useState<PrimaryTransportMode>(
    mapLegacyMode(initialTravelMode)
  );
  const [trainClass, setTrainClass] = useState<TrainClass>('Sleeper (SL)');
  const [trainType, setTrainType] = useState<TrainType>('Mail / Express');
  const [originStationOverride, setOriginStationOverride] = useState('');
  const [destStationOverride, setDestStationOverride] = useState('');
  const [busCategory, setBusCategory] = useState<BusCategory>('Express');
  const [flightClass, setFlightClass] = useState<FlightClass>('Economy');
  const [carType, setCarType] = useState<CarType>('Hatchback');

  // Local transport state
  const [localCategory, setLocalCategory] =
    useState<LocalTransportCategory>('Auto Rickshaw');
  const [localDailyKm, setLocalDailyKm] = useState(22);

  // Food state
  const [foodTier, setFoodTier] = useState<FoodBudgetTier>('Budget Food');
  const [mealsPerDay, setMealsPerDay] = useState(3);

  // Accommodation & sightseeing state
  const [accommodationCategory, setAccommodationCategory] =
    useState<AccommodationCategory>('Hostel');
  const [roomSharing, setRoomSharing] = useState<RoomSharingMode>('twin');
  const [studentIdDiscount, setStudentIdDiscount] = useState(true);

  // Manual overrides
  const [manualOpen, setManualOpen] = useState(false);
  const [overrides, setOverrides] = useState<ManualPriceOverrides>({});

  // Route distance fetched from /api/route-distance (Google Routes API or corridor fallback)
  const [routeDistanceState, setRouteDistanceState] = useState<{
    distanceKm: number | null;
    durationText: string;
    source: 'google-routes' | 'haversine-corridor';
  } | null>(null);

  // Sync destination changes cleanly (auto-select valid local transport & reset dest station override)
  useEffect(() => {
    setDestStationOverride('');
    setOverrides({});
    setManualOpen(false);
    setDays(Math.max(1, Math.min(15, initialDays || destination.recommendedDays || 2)));

    const availLocal = getAvailableLocalTransport(destination, days, students, 22);
    if (availLocal.length > 0 && !availLocal.some((o) => o.category === localCategory)) {
      setLocalCategory(availLocal[0].category);
    }

    // Automatically suggest Flight for island destinations that lack rail & road
    if (ISLAND_STATES.has(destination.state)) {
      setTransportMode('Flight');
    } else {
      setTransportMode(mapLegacyMode(initialTravelMode));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destination.id]);

  // Keep origin synced if parent changes start city / GPS
  useEffect(() => {
    setOriginCityId(initialOriginCityId || 'delhi');
    setOriginStationOverride('');
    setUseCustomOriginCoords(
      Boolean(userLat !== null && userLat !== undefined && userLon !== null && userLon !== undefined)
    );
  }, [initialOriginCityId, userLat, userLon]);

  // Notify parent when days / students / primary mode changes
  useEffect(() => {
    if (onSyncTripParams) {
      onSyncTripParams({
        days,
        students,
        travelMode: mapPrimaryToLegacyMode(transportMode),
      });
    }
  }, [days, students, transportMode, onSyncTripParams]);

  const activeOriginCity = useMemo(
    () => STARTING_CITIES.find((c) => c.id === originCityId) || STARTING_CITIES[0],
    [originCityId]
  );

  const effectiveOriginLat =
    useCustomOriginCoords && userLat !== null && userLat !== undefined
      ? userLat
      : activeOriginCity.lat;
  const effectiveOriginLon =
    useCustomOriginCoords && userLon !== null && userLon !== undefined
      ? userLon
      : activeOriginCity.lon;

  // Fetch route distance dynamically whenever origin or destination changes
  useEffect(() => {
    let cancelled = false;
    const hill = isHillOrNortheast(destination);
    const island = ISLAND_STATES.has(destination.state);

    fetchRouteDistanceApi({
      originLat: effectiveOriginLat,
      originLon: effectiveOriginLon,
      destLat: destination.lat,
      destLon: destination.lon,
      hill,
      island,
    })
      .then((res) => {
        if (!cancelled) {
          setRouteDistanceState({
            distanceKm: res.distanceKm,
            durationText: res.durationText,
            source: res.source,
          });
        }
      })
      .catch(() => {
        if (!cancelled) setRouteDistanceState(null);
      });

    return () => {
      cancelled = true;
    };
  }, [
    destination,
    effectiveOriginLat,
    effectiveOriginLon,
  ]);

  const inputs: SmartBudgetInputs = useMemo(
    () => ({
      originCityId,
      originLat: effectiveOriginLat,
      originLon: effectiveOriginLon,
      originLabel: useCustomOriginCoords && originLabel ? originLabel : undefined,
      originStationOverride,
      destStationOverride,
      travelDate,
      days,
      students,
      transportMode,
      trainClass,
      trainType,
      busCategory,
      flightClass,
      carType,
      localTransportCategory: localCategory,
      localDailyKm,
      foodTier,
      mealsPerDay,
      accommodationCategory,
      roomSharing,
      studentIdDiscount,
      overrides,
    }),
    [
      originCityId,
      effectiveOriginLat,
      effectiveOriginLon,
      useCustomOriginCoords,
      originLabel,
      originStationOverride,
      destStationOverride,
      travelDate,
      days,
      students,
      transportMode,
      trainClass,
      trainType,
      busCategory,
      flightClass,
      carType,
      localCategory,
      localDailyKm,
      foodTier,
      mealsPerDay,
      accommodationCategory,
      roomSharing,
      studentIdDiscount,
      overrides,
    ]
  );

  const result = useMemo(
    () =>
      calculateSmartBudget(
        destination,
        inputs,
        routeDistanceState?.distanceKm ?? null,
        routeDistanceState?.source
      ),
    [destination, inputs, routeDistanceState]
  );

  useEffect(() => {
    if (onBudgetChange) {
      onBudgetChange({
        perPersonTotalInr: result.breakdown.perPersonTotalInr,
        groupTotalInr: result.breakdown.groupTotalInr,
        days,
        nights: Math.max(0, days - 1),
        students,
        mode: result.transportSummary.mode,
        classOrCategory: result.transportSummary.selectedClassOrCategory,
        routeDistanceKm: result.routeDistanceKm,
      });
    }
  }, [
    onBudgetChange,
    result.breakdown.perPersonTotalInr,
    result.breakdown.groupTotalInr,
    days,
    students,
    result.transportSummary.mode,
    result.transportSummary.selectedClassOrCategory,
    result.routeDistanceKm,
  ]);

  const todayIso = new Date().toISOString().slice(0, 10);
  const isPastDate = Boolean(travelDate && travelDate < todayIso);

  const handleOverrideChange = (
    field: keyof ManualPriceOverrides,
    rawValue: string
  ) => {
    if (rawValue.trim() === '') {
      setOverrides((prev) => ({ ...prev, [field]: null }));
      return;
    }
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed) || parsed < 0) return;
    setOverrides((prev) => ({ ...prev, [field]: Math.min(500000, parsed) }));
  };

  const nights = Math.max(0, days - 1);
  const b = result.breakdown;
  const subtotalBeforeReserve = Math.max(
    1,
    b.roundTripTransportInr +
      b.localTransportInr +
      b.accommodationInr +
      b.foodAndBeveragesInr +
      b.sightseeingAndEntryInr +
      b.emergencyReserveInr
  );

  const breakdownBars = [
    {
      label: 'Round-Trip',
      amount: b.roundTripTransportInr,
      color: 'bg-[#1d4738]',
    },
    {
      label: 'Stay',
      amount: b.accommodationInr,
      color: 'bg-emerald-600',
    },
    {
      label: 'Food',
      amount: b.foodAndBeveragesInr,
      color: 'bg-amber-600',
    },
    {
      label: 'Local',
      amount: b.localTransportInr,
      color: 'bg-sky-600',
    },
    {
      label: 'Entry',
      amount: b.sightseeingAndEntryInr,
      color: 'bg-stone-500',
    },
    {
      label: '10% Reserve',
      amount: b.emergencyReserveInr,
      color: 'bg-stone-300',
    },
  ];

  return (
    <div
      id="smart-budget-calculator"
      className="bg-[#ebe5da]/65 rounded-3xl p-4 sm:p-6 lg:p-7 border border-black/10 space-y-6 animate-fade-up"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-black/10">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#1d4738]">
              <Calculator className="w-3.5 h-3.5" />
              Smart Travel Budget Calculator
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white text-[#1d4738] border border-black/8">
              Destination-Aware · Est. INR
            </span>
            {result.isManualOverrideActive && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-300">
                Custom Prices Active
              </span>
            )}
          </div>
          <h3 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#141714]">
            Student Budget Breakdown — {destination.name}
          </h3>
          <p className="text-xs sm:text-sm text-[#5a6159] mt-0.5">
            {destination.district}, {destination.state} · Live calculations from{' '}
            <strong className="text-[#141714]">{result.originLabel}</strong>
            {result.routeDistanceKm !== null && (
              <>
                {' '}
                ·{' '}
                <span className="font-mono text-[#1d4738] font-semibold">
                  {result.routeDistanceKm.toLocaleString('en-IN')} km
                </span>{' '}
                route ({routeDistanceState?.durationText || 'corridor est.'})
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#5a6159]">
          <span className="bg-white/90 px-3 py-1.5 rounded-full border border-black/8 font-mono">
            Updated: {result.lastUpdatedDate}
          </span>
        </div>
      </div>

      {/* Top Interactive Trip Controls Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 bg-white rounded-2xl p-3.5 sm:p-4 border border-black/8 shadow-xs">
        {/* Starting City */}
        <div className="lg:col-span-4">
          <label
            htmlFor="calc-origin-city"
            className="text-[10px] font-semibold uppercase tracking-wider text-[#5a6159] flex items-center justify-between mb-1"
          >
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3 h-3 text-[#1d4738]" />
              Starting Location
            </span>
            {useCustomOriginCoords && (
              <button
                type="button"
                onClick={() => setUseCustomOriginCoords(false)}
                className="text-[10px] text-[#1d4738] underline cursor-pointer"
              >
                Use city dropdown
              </button>
            )}
          </label>
          {useCustomOriginCoords ? (
            <div className="w-full bg-[#e7ede9]/60 border border-[#1d4738]/25 rounded-xl px-3 py-2 text-xs font-semibold text-[#1d4738] truncate">
              {originLabel || 'Detected GPS / Map Pin'}
            </div>
          ) : (
            <select
              id="calc-origin-city"
              value={originCityId}
              onChange={(e) => {
                setOriginCityId(e.target.value);
                setOriginStationOverride('');
                setUseCustomOriginCoords(false);
              }}
              className="w-full bg-[#f7f5f0] border border-black/10 rounded-xl px-3 py-2 text-xs sm:text-sm font-semibold text-[#141714]"
            >
              {STARTING_CITIES.map((city) => (
                <option key={city.id} value={city.id}>
                  {city.name}, {city.state}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Travel Date */}
        <div className="lg:col-span-3">
          <label
            htmlFor="calc-travel-date"
            className="text-[10px] font-semibold uppercase tracking-wider text-[#5a6159] flex items-center gap-1 mb-1"
          >
            <Calendar className="w-3 h-3 text-[#1d4738]" />
            Travel Date
          </label>
          <input
            id="calc-travel-date"
            type="date"
            value={travelDate}
            onChange={(e) => setTravelDate(e.target.value)}
            className={`w-full bg-[#f7f5f0] border rounded-xl px-3 py-2 text-xs sm:text-sm font-mono font-medium text-[#141714] ${
              isPastDate ? 'border-amber-500' : 'border-black/10'
            }`}
          />
          {isPastDate && (
            <p className="text-[10px] text-amber-700 mt-0.5">
              Date is in the past; pick a future date for advance airfare estimates.
            </p>
          )}
        </div>

        {/* Duration (Days / Nights) */}
        <div className="lg:col-span-2">
          <label className="text-[10px] font-semibold uppercase tracking-wider text-[#5a6159] block mb-1">
            Duration ({days}D / {nights}N)
          </label>
          <div className="flex items-center bg-[#f7f5f0] border border-black/10 rounded-xl overflow-hidden">
            <button
              type="button"
              aria-label="Decrease trip days"
              onClick={() => setDays((d) => Math.max(1, d - 1))}
              className="px-2.5 py-2 hover:bg-[#ebe5da] text-[#141714] cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="flex-1 text-center font-mono text-xs sm:text-sm font-semibold text-[#141714]">
              {days} {days === 1 ? 'Day' : 'Days'}
            </span>
            <button
              type="button"
              aria-label="Increase trip days"
              onClick={() => setDays((d) => Math.min(15, d + 1))}
              className="px-2.5 py-2 hover:bg-[#ebe5da] text-[#141714] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Students Count */}
        <div className="lg:col-span-3">
          <label
            htmlFor="calc-students-input"
            className="text-[10px] font-semibold uppercase tracking-wider text-[#5a6159] flex items-center gap-1 mb-1"
          >
            <Users className="w-3 h-3 text-[#1d4738]" />
            Number of Students
          </label>
          <div className="flex items-center gap-1.5">
            <div className="flex-1 flex items-center bg-[#f7f5f0] border border-black/10 rounded-xl overflow-hidden">
              <button
                type="button"
                aria-label="Decrease number of students"
                onClick={() => setStudents((s) => Math.max(1, s - 1))}
                className="px-2.5 py-2 hover:bg-[#ebe5da] text-[#141714] cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                id="calc-students-input"
                type="number"
                min={1}
                max={30}
                value={students}
                onChange={(e) => {
                  const val = Math.round(Number(e.target.value));
                  if (Number.isFinite(val)) {
                    setStudents(Math.max(1, Math.min(30, val)));
                  }
                }}
                className="w-12 text-center bg-transparent font-mono text-xs sm:text-sm font-semibold text-[#141714] focus:outline-none"
              />
              <button
                type="button"
                aria-label="Increase number of students"
                onClick={() => setStudents((s) => Math.min(30, s + 1))}
                className="px-2.5 py-2 hover:bg-[#ebe5da] text-[#141714] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            {[1, 4, 6].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setStudents(preset)}
                className={`px-2.5 py-2 rounded-xl text-[11px] font-mono font-semibold cursor-pointer border transition-colors ${
                  students === preset
                    ? 'bg-[#1d4738] text-white border-[#1d4738]'
                    : 'bg-[#f7f5f0] text-[#5a6159] border-black/10 hover:text-[#141714]'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Split: Left Configurator Tabs (7 cols) + Right Live Breakdown & Summary (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: 4 Intelligent Estimator Modules */}
        <div className="lg:col-span-7 space-y-4">
          {/* Section Switcher Tabs */}
          <div
            role="tablist"
            aria-label="Budget estimator modules"
            className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 bg-white rounded-2xl border border-black/8"
          >
            {[
              {
                id: 'transport' as const,
                label: '1. Round-Trip',
                sub: formatINR(b.roundTripTransportInr),
                icon: TrainFront,
              },
              {
                id: 'local' as const,
                label: '2. Local Transit',
                sub: formatINR(b.localTransportInr),
                icon: Navigation,
              },
              {
                id: 'food' as const,
                label: '3. Local Food',
                sub: formatINR(b.foodAndBeveragesInr),
                icon: Utensils,
              },
              {
                id: 'stay' as const,
                label: '4. Stay & Entry',
                sub: formatINR(b.accommodationInr + b.sightseeingAndEntryInr),
                icon: BedDouble,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-2.5 rounded-xl text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-[#1d4738] text-white shadow-sm'
                      : 'bg-[#f7f5f0]/80 text-[#141714] hover:bg-[#ebe5da]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </div>
                  <p
                    className={`font-mono text-[11px] mt-0.5 ${
                      active ? 'text-white/90' : 'text-[#1d4738] font-semibold'
                    }`}
                  >
                    {tab.sub}
                  </p>
                </button>
              );
            })}
          </div>

          {/* MODULE 1: ROUND-TRIP TRANSPORT CALCULATOR */}
          {activeTab === 'transport' && (
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-black/8 space-y-4 animate-fade-up">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-[#141714]">
                  Round-Trip Transport Calculator
                </h4>
                <span className="text-[11px] font-mono text-[#5a6159]">
                  {result.routeDistanceSource === 'google-routes'
                    ? 'Google Routes distance'
                    : 'Corridor distance est.'}
                </span>
              </div>

              {/* Primary Mode Buttons */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { mode: 'Train' as const, icon: TrainFront },
                    { mode: 'Bus' as const, icon: Bus },
                    { mode: 'Flight' as const, icon: Plane },
                    { mode: 'Car / Taxi' as const, icon: Car },
                  ] as const
                ).map(({ mode, icon: Icon }) => {
                  const active = transportMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setTransportMode(mode)}
                      className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold border cursor-pointer transition-all ${
                        active
                          ? 'bg-[#141714] text-white border-[#141714]'
                          : 'bg-[#f7f5f0] text-[#141714] border-black/10 hover:bg-[#ebe5da]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{mode}</span>
                    </button>
                  );
                })}
              </div>

              {/* Availability Warning if island/no-rail */}
              {!result.transportSummary.available && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-950">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <p>{result.transportSummary.availabilityNote}</p>
                </div>
              )}

              {/* TRAIN OPTIONS */}
              {transportMode === 'Train' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label
                          htmlFor="calc-origin-stn"
                          className="text-[11px] font-semibold text-[#5a6159]"
                        >
                          Starting Railway Station
                        </label>
                        {originStationOverride && (
                          <button
                            type="button"
                            onClick={() => setOriginStationOverride('')}
                            className="text-[10px] text-[#1d4738] underline cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                      <input
                        id="calc-origin-stn"
                        type="text"
                        placeholder={`${result.originHub.stationName} (${result.originHub.stationCode})`}
                        value={originStationOverride}
                        onChange={(e) => setOriginStationOverride(e.target.value)}
                        className="w-full bg-[#f7f5f0] border border-black/10 rounded-xl px-3 py-2 text-xs font-medium text-[#141714] placeholder:text-[#141714]/80"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label
                          htmlFor="calc-dest-stn"
                          className="text-[11px] font-semibold text-[#5a6159]"
                        >
                          Destination Railway Station / Railhead
                        </label>
                        {destStationOverride && (
                          <button
                            type="button"
                            onClick={() => setDestStationOverride('')}
                            className="text-[10px] text-[#1d4738] underline cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                      <input
                        id="calc-dest-stn"
                        type="text"
                        placeholder={`${result.destinationHub.stationName} (${result.destinationHub.stationCode})`}
                        value={destStationOverride}
                        onChange={(e) => setDestStationOverride(e.target.value)}
                        className="w-full bg-[#f7f5f0] border border-black/10 rounded-xl px-3 py-2 text-xs font-medium text-[#141714] placeholder:text-[#141714]/80"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-[#5a6159] block mb-1.5">
                      Select Train Class (IRCTC Distance-Slab Model)
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {TRAIN_CLASSES.map((cls) => (
                        <button
                          key={cls}
                          type="button"
                          onClick={() => setTrainClass(cls)}
                          className={`px-2.5 py-2 rounded-xl text-[11px] font-semibold border text-left cursor-pointer transition-colors ${
                            trainClass === cls
                              ? 'bg-[#e7ede9] border-[#1d4738] text-[#1d4738]'
                              : 'bg-[#f7f5f0] border-black/8 text-[#141714] hover:bg-[#ebe5da]'
                          }`}
                        >
                          {cls}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="calc-train-type"
                      className="text-[11px] font-semibold text-[#5a6159] block mb-1"
                    >
                      Train Type &amp; Applicable Surcharges
                    </label>
                    <select
                      id="calc-train-type"
                      value={trainType}
                      onChange={(e) => setTrainType(e.target.value as TrainType)}
                      className="w-full bg-[#f7f5f0] border border-black/10 rounded-xl px-3 py-2 text-xs font-semibold text-[#141714]"
                    >
                      {TRAIN_TYPES.map((tt) => (
                        <option key={tt} value={tt}>
                          {tt}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Official IRCTC Link & Disclaimer */}
                  <div className="bg-[#f7f5f0] rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs border border-black/6">
                    <span className="text-[#5a6159]">
                      Indicative slab fare only—<strong>not a confirmed booking price</strong>.
                    </span>
                    <a
                      href={IRCTC_OFFICIAL_FARE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-[#1d4738] hover:underline"
                    >
                      Official IRCTC Fare Enquiry
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              )}

              {/* BUS OPTIONS */}
              {transportMode === 'Bus' && (
                <div className="space-y-3">
                  <label className="text-[11px] font-semibold text-[#5a6159] block">
                    Select Bus Category (SRTC / Intercity Coach)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {BUS_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setBusCategory(cat)}
                        className={`px-3 py-2.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                          busCategory === cat
                            ? 'bg-[#e7ede9] border-[#1d4738] text-[#1d4738]'
                            : 'bg-[#f7f5f0] border-black/8 text-[#141714] hover:bg-[#ebe5da]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-[#5a6159]">
                    {result.transportSummary.availabilityNote}
                  </p>
                </div>
              )}

              {/* FLIGHT OPTIONS */}
              {transportMode === 'Flight' && (
                <div className="space-y-3">
                  <label className="text-[11px] font-semibold text-[#5a6159] block">
                    Select Cabin Class (Indicative Return Airfare)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {FLIGHT_CLASSES.map((fc) => (
                      <button
                        key={fc}
                        type="button"
                        onClick={() => setFlightClass(fc)}
                        className={`px-3 py-2.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                          flightClass === fc
                            ? 'bg-[#e7ede9] border-[#1d4738] text-[#1d4738]'
                            : 'bg-[#f7f5f0] border-black/8 text-[#141714] hover:bg-[#ebe5da]'
                        }`}
                      >
                        {fc}
                      </button>
                    ))}
                  </div>
                  <div className="bg-[#f7f5f0] rounded-xl p-3 text-xs text-[#5a6159] flex items-start gap-2">
                    <Info className="w-4 h-4 text-[#1d4738] shrink-0 mt-0.5" />
                    <span>{result.transportSummary.availabilityNote}</span>
                  </div>
                </div>
              )}

              {/* CAR / TAXI OPTIONS */}
              {transportMode === 'Car / Taxi' && (
                <div className="space-y-3">
                  <label className="text-[11px] font-semibold text-[#5a6159] block">
                    Select Vehicle Type (Fuel + Distance + Toll Split)
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {CAR_TYPES.map((ct) => (
                      <button
                        key={ct}
                        type="button"
                        onClick={() => setCarType(ct)}
                        className={`px-3 py-2.5 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                          carType === ct
                            ? 'bg-[#e7ede9] border-[#1d4738] text-[#1d4738]'
                            : 'bg-[#f7f5f0] border-black/8 text-[#141714] hover:bg-[#ebe5da]'
                        }`}
                      >
                        {ct}
                      </button>
                    ))}
                  </div>

                  {result.transportSummary.fuelInfo && (
                    <div className="bg-[#f7f5f0] rounded-xl p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border border-black/6">
                      <div>
                        <span className="text-[10px] uppercase text-[#5a6159] block">
                          Round-Trip Road
                        </span>
                        <span className="font-mono font-semibold text-[#141714]">
                          {result.transportSummary.fuelInfo.roundTripRoadKm.toLocaleString('en-IN')}{' '}
                          km
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-[#5a6159] block">
                          Est. Fuel ({result.transportSummary.fuelInfo.mileageKmPerLitre} km/L)
                        </span>
                        <span className="font-mono font-semibold text-[#141714] inline-flex items-center gap-1">
                          <Fuel className="w-3 h-3 text-[#1d4738]" />
                          {result.transportSummary.fuelInfo.fuelLitres} L
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-[#5a6159] block">
                          Fuel Cost
                        </span>
                        <span className="font-mono font-semibold text-[#1d4738]">
                          {formatINR(result.transportSummary.fuelInfo.fuelCostInr)}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase text-[#5a6159] block">
                          Tolls &amp; Allowance
                        </span>
                        <span className="font-mono font-semibold text-[#141714]">
                          {formatINR(result.transportSummary.fuelInfo.tollAndDriverInr)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Route Specs Summary */}
              <div className="pt-3 border-t border-black/8 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {result.transportSummary.details.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-2 bg-[#f7f5f0]/70 rounded-xl px-3 py-2"
                  >
                    <span className="text-[#5a6159]">{row.label}</span>
                    <span className="font-mono font-semibold text-[#141714] text-right truncate max-w-[190px]">
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* MODULE 2: DESTINATION-BASED LOCAL TRANSPORT */}
          {activeTab === 'local' && (
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-black/8 space-y-4 animate-fade-up">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-[#141714]">
                    Available Local Transport in {destination.name}
                  </h4>
                  <p className="text-xs text-[#5a6159]">
                    Showing only transport modes realistically operating in{' '}
                    {destination.district}, {destination.state}.
                  </p>
                </div>
                <span className="text-[11px] font-mono font-semibold text-[#1d4738] bg-[#e7ede9] px-2.5 py-1 rounded-full">
                  {result.localTransportSummary.availableOptions.length} modes available
                </span>
              </div>

              {/* Daily Local Travel Distance Slider */}
              <div className="bg-[#f7f5f0] rounded-xl p-3.5 border border-black/6">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label
                    htmlFor="calc-local-km"
                    className="font-semibold text-[#141714]"
                  >
                    Estimated Daily Local Sightseeing Distance
                  </label>
                  <span className="font-mono font-bold text-[#1d4738]">
                    {localDailyKm} km / day
                  </span>
                </div>
                <input
                  id="calc-local-km"
                  type="range"
                  min={5}
                  max={100}
                  step={1}
                  value={localDailyKm}
                  onChange={(e) => setLocalDailyKm(Number(e.target.value))}
                  className="w-full accent-[#1d4738] cursor-pointer"
                />
                <div className="flex justify-between text-[10px] text-[#5a6159] mt-0.5">
                  <span>5 km (Walkable core)</span>
                  <span>25 km (City hops)</span>
                  <span>60–100 km (Wide sightseeing)</span>
                </div>
              </div>

              {/* Available Local Transport Cards (unavailable options strictly omitted) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {result.localTransportSummary.availableOptions.map((opt) => {
                  const active =
                    result.localTransportSummary.selectedOption.category ===
                    opt.category;
                  return (
                    <button
                      key={opt.category}
                      type="button"
                      onClick={() => setLocalCategory(opt.category)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-[#e7ede9] border-[#1d4738] ring-1 ring-[#1d4738]'
                          : 'bg-[#f7f5f0] border-black/8 hover:bg-[#ebe5da]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#141714]">
                          {opt.category}
                        </span>
                        <span className="font-mono text-xs font-bold text-[#1d4738]">
                          {formatINR(opt.dailyEstimateForGroupInr)}/day
                        </span>
                      </div>
                      <p className="text-[11px] text-[#5a6159] mt-1 leading-snug">
                        {opt.note}
                      </p>
                      <p className="text-[10px] font-mono text-[#5a6159] mt-1">
                        {opt.pricingUnit === 'per-vehicle'
                          ? `Shared up to ${opt.maxPassengersPerUnit} students/unit`
                          : 'Per-seat fare'}{' '}
                        · Total ({days}d):{' '}
                        <strong className="text-[#141714]">
                          {formatINR(opt.totalEstimateForGroupInr)}
                        </strong>
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="bg-[#f7f5f0] rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#5a6159]">
                  Daily Est. ({students} {students === 1 ? 'student' : 'students'}):{' '}
                  <strong className="font-mono text-[#141714]">
                    {formatINR(result.localTransportSummary.dailyGroupInr)}/day
                  </strong>{' '}
                  ({formatINR(result.localTransportSummary.dailyPerPersonInr)}/student)
                </span>
                <span className="font-mono font-semibold text-[#1d4738]">
                  Total ({days} days): {formatINR(result.localTransportSummary.totalGroupInr)}
                </span>
              </div>
            </div>
          )}

          {/* MODULE 3: SMART LOCAL FOOD ESTIMATOR */}
          {activeTab === 'food' && (
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-black/8 space-y-4 animate-fade-up">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-semibold text-[#141714]">
                    Smart Local Food Estimator — {destination.name}
                  </h4>
                  <p className="text-xs text-[#1d4738] font-medium">
                    {result.foodSummary.cuisineLabel}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="calc-meals-day"
                    className="text-[11px] font-semibold text-[#5a6159]"
                  >
                    Meals/day:
                  </label>
                  <select
                    id="calc-meals-day"
                    value={mealsPerDay}
                    onChange={(e) => setMealsPerDay(Number(e.target.value))}
                    className="bg-[#f7f5f0] border border-black/10 rounded-lg px-2 py-1 text-xs font-mono font-semibold"
                  >
                    {[2, 3, 4, 5].map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Food Budget Tiers */}
              <div className="grid grid-cols-3 gap-2">
                {FOOD_TIERS.map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setFoodTier(tier)}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                      foodTier === tier
                        ? 'bg-[#141714] text-white border-[#141714]'
                        : 'bg-[#f7f5f0] text-[#141714] border-black/10 hover:bg-[#ebe5da]'
                    }`}
                  >
                    {tier}
                  </button>
                ))}
              </div>

              {/* 6-Item Destination-Specific Cuisine Breakdown */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {result.foodSummary.items.map((item) => (
                  <div
                    key={item.slot}
                    className="bg-[#f7f5f0] rounded-xl p-3 border border-black/6 flex flex-col justify-between gap-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#1d4738]">
                        {item.slot}
                      </span>
                      <span className="font-mono text-xs font-bold text-[#141714]">
                        ~{formatINR(item.perServingInr)}
                      </span>
                    </div>
                    <p className="text-xs text-[#141714] font-medium leading-snug">
                      {item.dishHighlight}
                    </p>
                    <p className="text-[10px] font-mono text-[#5a6159]">
                      Est. range: {formatINR(item.minInr)} – {formatINR(item.maxInr)}
                    </p>
                  </div>
                ))}
              </div>

              {/* Formula Callout */}
              <div className="bg-[#e7ede9]/70 rounded-xl p-3 border border-[#1d4738]/20 text-xs space-y-1">
                <p className="font-semibold text-[#1d4738]">
                  Food Cost = Avg Meal Cost × Meals/Day × Days × Students
                </p>
                <p className="font-mono text-[#141714]">
                  {result.foodSummary.formulaText} ={' '}
                  <strong className="text-[#1d4738]">
                    {formatINR(result.foodSummary.totalGroupInr)}
                  </strong>
                </p>
              </div>
            </div>
          )}

          {/* MODULE 4: SMART ACCOMMODATION & SIGHTSEEING */}
          {activeTab === 'stay' && (
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-black/8 space-y-4 animate-fade-up">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-[#141714]">
                  Smart Accommodation Estimator ({nights}{' '}
                  {nights === 1 ? 'Night' : 'Nights'})
                </h4>
                <span className="text-xs font-mono text-[#1d4738] font-semibold">
                  {result.accommodationSummary.unitsNeeded}{' '}
                  {result.accommodationSummary.unitLabel}
                  {result.accommodationSummary.unitsNeeded > 1 ? 's' : ''} needed
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {result.accommodationSummary.allOptions.map((opt) => {
                  const active = accommodationCategory === opt.category;
                  return (
                    <button
                      key={opt.category}
                      type="button"
                      onClick={() => {
                        setAccommodationCategory(opt.category);
                        if (opt.category === 'Hostel') setRoomSharing('dorm');
                        else if (roomSharing === 'dorm') setRoomSharing('twin');
                      }}
                      className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                        active
                          ? 'bg-[#e7ede9] border-[#1d4738] text-[#1d4738]'
                          : 'bg-[#f7f5f0] border-black/8 text-[#141714] hover:bg-[#ebe5da]'
                      }`}
                    >
                      <span className="text-xs font-semibold block">
                        {opt.category}
                      </span>
                      <span className="font-mono text-[11px] font-bold">
                        ~{formatINR(opt.baseRatePerNightInr)}/{opt.unitLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Room-sharing options */}
              {accommodationCategory !== 'Hostel' && (
                <div>
                  <label className="text-[11px] font-semibold text-[#5a6159] block mb-1.5">
                    Room-Sharing Arrangement
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        { id: 'single' as const, label: 'Single (1/room)' },
                        { id: 'twin' as const, label: 'Twin (2/room)' },
                        { id: 'triple' as const, label: 'Triple (3/room)' },
                        { id: 'quad' as const, label: 'Quad (4/room)' },
                      ] as const
                    ).map((sh) => (
                      <button
                        key={sh.id}
                        type="button"
                        onClick={() => setRoomSharing(sh.id)}
                        className={`px-2.5 py-2 rounded-xl text-[11px] font-semibold border cursor-pointer ${
                          roomSharing === sh.id
                            ? 'bg-[#141714] text-white border-[#141714]'
                            : 'bg-[#f7f5f0] text-[#141714] border-black/8'
                        }`}
                      >
                        {sh.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {nights === 0 && (
                <p className="text-xs text-[#5a6159] bg-[#f7f5f0] rounded-xl p-3">
                  1-day trip selected (0 nights) — accommodation cost is ₹0. Increase
                  duration above to include overnight stays.
                </p>
              )}

              {/* Sightseeing & Student ID Discount */}
              <div className="pt-3 border-t border-black/8 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#141714] inline-flex items-center gap-1.5">
                    <Ticket className="w-4 h-4 text-[#1d4738]" />
                    Sightseeing &amp; Entry Fees
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1d4738] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={studentIdDiscount}
                      onChange={(e) => setStudentIdDiscount(e.target.checked)}
                      className="accent-[#1d4738] w-3.5 h-3.5 cursor-pointer"
                    />
                    <GraduationCap className="w-3.5 h-3.5" />
                    Student ID Concession
                  </label>
                </div>
                <p className="text-xs text-[#5a6159]">
                  {result.sightseeingSummary.note}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: LIVE EXPENSE BREAKDOWN + SUMMARY + MANUAL OVERRIDES */}
        <div className="lg:col-span-5 space-y-4">
          {/* Live 6-Line Breakdown Card */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-black/10 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-editorial text-xl font-semibold text-[#141714]">
                Live Expense Breakdown
              </h4>
              <span className="text-[11px] font-mono text-[#1d4738] font-semibold">
                {students} {students === 1 ? 'Student' : 'Students'} · {days}D/{nights}N
              </span>
            </div>

            {/* Proportional Visual Bar */}
            <div
              className="h-2.5 w-full rounded-full overflow-hidden flex bg-[#f7f5f0]"
              aria-label="Expense proportion bar"
            >
              {breakdownBars.map((seg) => {
                const pct = Math.max(2, Math.round((seg.amount / subtotalBeforeReserve) * 100));
                return (
                  <div
                    key={seg.label}
                    style={{ width: `${pct}%` }}
                    title={`${seg.label}: ${formatINR(seg.amount)}`}
                    className={`${seg.color} transition-all duration-300`}
                  />
                );
              })}
            </div>

            {/* 6 Required Expense Lines */}
            <div className="space-y-2.5 text-xs sm:text-sm">
              <div className="flex justify-between gap-2">
                <div>
                  <span className="text-[#141714] font-medium block">
                    1. Round-trip transport
                  </span>
                  <span className="text-[11px] text-[#5a6159]">
                    {result.transportSummary.mode} ({result.transportSummary.selectedClassOrCategory})
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-mono font-semibold text-[#141714] block">
                    {formatINR(b.roundTripTransportInr)}
                  </span>
                  <span className="text-[10px] font-mono text-[#5a6159]">
                    {formatINR(result.transportSummary.minRoundTripGroupInr)}–
                    {formatINR(result.transportSummary.maxRoundTripGroupInr)}
                  </span>
                </div>
              </div>

              <div className="flex justify-between gap-2">
                <div>
                  <span className="text-[#141714] font-medium block">
                    2. Local transport
                  </span>
                  <span className="text-[11px] text-[#5a6159]">
                    {result.localTransportSummary.selectedOption.category} ({days} days)
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-mono font-semibold text-[#141714] block">
                    {formatINR(b.localTransportInr)}
                  </span>
                  <span className="text-[10px] font-mono text-[#5a6159]">
                    {formatINR(result.localTransportSummary.dailyGroupInr)}/day
                  </span>
                </div>
              </div>

              <div className="flex justify-between gap-2">
                <div>
                  <span className="text-[#141714] font-medium block">
                    3. Accommodation
                  </span>
                  <span className="text-[11px] text-[#5a6159]">
                    {result.accommodationSummary.category} ·{' '}
                    {result.accommodationSummary.unitsNeeded}{' '}
                    {result.accommodationSummary.unitLabel}
                    {result.accommodationSummary.unitsNeeded > 1 ? 's' : ''} × {nights}N
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-mono font-semibold text-[#141714] block">
                    {formatINR(b.accommodationInr)}
                  </span>
                  <span className="text-[10px] font-mono text-[#5a6159]">
                    {formatINR(result.accommodationSummary.ratePerUnitNightInr)}/night
                  </span>
                </div>
              </div>

              <div className="flex justify-between gap-2">
                <div>
                  <span className="text-[#141714] font-medium block">
                    4. Food and beverages
                  </span>
                  <span className="text-[11px] text-[#5a6159]">
                    {result.foodSummary.tier} · {mealsPerDay} meals/day
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-mono font-semibold text-[#141714] block">
                    {formatINR(b.foodAndBeveragesInr)}
                  </span>
                  <span className="text-[10px] font-mono text-[#5a6159]">
                    {formatINR(result.foodSummary.dailyPerStudentInr)}/student/day
                  </span>
                </div>
              </div>

              <div className="flex justify-between gap-2">
                <div>
                  <span className="text-[#141714] font-medium block">
                    5. Sightseeing and entry fees
                  </span>
                  <span className="text-[11px] text-[#5a6159]">
                    {result.sightseeingSummary.studentDiscountApplied
                      ? 'With Student ID discount'
                      : 'Standard visitor tickets'}
                  </span>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-mono font-semibold text-[#141714] block">
                    {formatINR(b.sightseeingAndEntryInr)}
                  </span>
                  <span className="text-[10px] font-mono text-[#5a6159]">
                    {formatINR(result.sightseeingSummary.perPersonInr)}/student
                  </span>
                </div>
              </div>

              <div className="flex justify-between gap-2">
                <span className="text-[#5a6159]">6. Emergency reserve (10%)</span>
                <span className="font-mono font-semibold text-[#141714]">
                  {formatINR(b.emergencyReserveInr)}
                </span>
              </div>
            </div>

            {/* Totals: Per Person Total & Group Total */}
            <div className="pt-3.5 border-t border-black/10 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#1d4738] block">
                    Per Person Total
                  </span>
                  <span className="text-[11px] font-mono text-[#5a6159]">
                    Range: {formatINR(b.minPerPersonInr)} – {formatINR(b.maxPerPersonInr)}
                  </span>
                </div>
                <span className="font-mono text-2xl font-bold text-[#1d4738]">
                  {formatINR(b.perPersonTotalInr)}
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-2 bg-[#f7f5f0] rounded-xl px-3.5 py-2.5">
                <div>
                  <span className="text-xs font-semibold text-[#141714] block">
                    Group Total ({students} {students === 1 ? 'Student' : 'Students'})
                  </span>
                  <span className="text-[10px] font-mono text-[#5a6159]">
                    Range: {formatINR(b.minGroupTotalInr)} – {formatINR(b.maxGroupTotalInr)}
                  </span>
                </div>
                <span className="font-mono text-lg font-bold text-[#141714]">
                  {formatINR(b.groupTotalInr)}
                </span>
              </div>
            </div>

            {/* Clear Trip Summary Block */}
            <div className="bg-[#e7ede9]/60 rounded-xl p-3.5 border border-[#1d4738]/20 space-y-1.5 text-xs">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1d4738] flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Trip Budget Summary
              </p>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                <span className="text-[#5a6159]">Destination:</span>
                <span className="font-semibold text-[#141714] text-right truncate">
                  {destination.name}, {destination.state}
                </span>
                <span className="text-[#5a6159]">Transport:</span>
                <span className="font-semibold text-[#141714] text-right truncate">
                  {result.transportSummary.mode}
                </span>
                <span className="text-[#5a6159]">Class / Category:</span>
                <span className="font-semibold text-[#141714] text-right truncate">
                  {result.transportSummary.selectedClassOrCategory}
                </span>
                <span className="text-[#5a6159]">Duration:</span>
                <span className="font-mono font-semibold text-[#141714] text-right">
                  {days} Days / {nights} Nights
                </span>
                <span className="text-[#5a6159]">Students:</span>
                <span className="font-mono font-semibold text-[#141714] text-right">
                  {students}
                </span>
              </div>
            </div>

            {/* Manual Price Override Drawer */}
            <div className="pt-1">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setManualOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1d4738] hover:underline cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  {manualOpen
                    ? 'Hide Manual Price Adjustments'
                    : 'Manual Price Adjustment'}
                </button>
                {result.isManualOverrideActive && (
                  <button
                    type="button"
                    onClick={() => setOverrides({})}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 hover:underline cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset Estimates
                  </button>
                )}
              </div>

              {manualOpen && (
                <div className="mt-3 bg-[#f7f5f0] rounded-xl p-3.5 border border-black/8 grid grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <label className="text-[10px] font-semibold text-[#5a6159] block mb-1">
                      Round-Trip / Student (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      placeholder={String(result.transportSummary.roundTripPerPersonInr)}
                      value={overrides.roundTripPerPersonInr ?? ''}
                      onChange={(e) =>
                        handleOverrideChange('roundTripPerPersonInr', e.target.value)
                      }
                      className="w-full bg-white border border-black/10 rounded-lg px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-[#5a6159] block mb-1">
                      Local Transit / Day Group (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      placeholder={String(result.localTransportSummary.dailyGroupInr)}
                      value={overrides.localTransportPerDayGroupInr ?? ''}
                      onChange={(e) =>
                        handleOverrideChange(
                          'localTransportPerDayGroupInr',
                          e.target.value
                        )
                      }
                      className="w-full bg-white border border-black/10 rounded-lg px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-[#5a6159] block mb-1">
                      Avg Meal Cost (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      placeholder={String(result.foodSummary.averageMealCostInr)}
                      value={overrides.averageMealCostInr ?? ''}
                      onChange={(e) =>
                        handleOverrideChange('averageMealCostInr', e.target.value)
                      }
                      className="w-full bg-white border border-black/10 rounded-lg px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-[#5a6159] block mb-1">
                      Stay / {result.accommodationSummary.unitLabel} / Night (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      placeholder={String(
                        result.accommodationSummary.ratePerUnitNightInr
                      )}
                      value={overrides.stayRatePerNightInr ?? ''}
                      onChange={(e) =>
                        handleOverrideChange('stayRatePerNightInr', e.target.value)
                      }
                      className="w-full bg-white border border-black/10 rounded-lg px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-[10px] font-semibold text-[#5a6159] block mb-1">
                      Sightseeing Entry / Student (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      placeholder={String(result.sightseeingSummary.perPersonInr)}
                      value={overrides.sightseeingEntryPerPersonInr ?? ''}
                      onChange={(e) =>
                        handleOverrideChange(
                          'sightseeingEntryPerPersonInr',
                          e.target.value
                        )
                      }
                      className="w-full bg-white border border-black/10 rounded-lg px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                </div>
              )}
            </div>

            {onReserveWithBudget && (
              <button
                type="button"
                onClick={() =>
                  onReserveWithBudget(b.perPersonTotalInr, b.groupTotalInr)
                }
                className="w-full bg-[#1d4738] hover:bg-[#15362a] text-white text-xs sm:text-sm font-semibold py-3 rounded-full cursor-pointer transition-colors"
              >
                Use This Budget &amp; Reserve Trip ({formatINR(b.perPersonTotalInr)}/student)
              </button>
            )}
          </div>

          {/* Data Sources & Transparency Footer */}
          <div className="bg-white/80 rounded-2xl p-4 border border-black/8 text-[11px] text-[#5a6159] space-y-1.5">
            <p className="font-semibold text-[#141714] flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-[#1d4738]" />
              Data Sources &amp; Accuracy Notice (Updated {result.lastUpdatedDate})
            </p>
            <ul className="list-disc pl-4 space-y-0.5">
              {result.dataSources.map((src) => (
                <li key={src}>{src}</li>
              ))}
            </ul>
            <p className="pt-1 leading-relaxed">
              Displayed fares and expenses are indicative planning estimates, not
              confirmed booking prices or live seat inventory. Verify live rail fares on{' '}
              <a
                href={IRCTC_OFFICIAL_FARE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#1d4738] font-semibold underline"
              >
                IRCTC Fare Enquiry
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
