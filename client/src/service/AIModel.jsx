// Enhanced AIModel.js
import { GoogleGenerativeAI } from "@google/generative-ai";

const apiKey = import.meta.env.VITE_GOOGLE_GEMINI_AI_API_KEY || "";
const genAI = apiKey ? new GoogleGenerativeAI(apiKey) : null;

// --- 1. ENHANCED Geocoding (with place type details) ---
async function geocodeLocation(location) {
  console.log("📍 Geocoding:", location);
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(location)}&limit=1&addressdetails=1`
    );
    const data = await response.json();
    if (data.length > 0) {
      const details = data[0];
      // Store useful info for later queries (city, country)
      return {
        lat: parseFloat(details.lat),
        lng: parseFloat(details.lon),
        displayName: details.display_name,
        type: details.type
      };
    }
    throw new Error('Location not found');
  } catch (error) {
    console.error("Geocoding failed:", error);
    throw error;
  }
}

// --- 2. REAL IMAGE FETCHER (Using Unsplash API) ---
async function fetchPlaceImage(query, location, type) {
  // Add safe keywords to avoid inappropriate content
  const safeKeywords = type === 'hotel' ? 'hotel,building' : 'landmark,travel';
  const searchQuery = `${query},${location},${safeKeywords}`.replace(/\s+/g, ',');

  try {
    // LoremFlickr is a more reliable alternative to the deprecated Unsplash source redirect
    const imageUrl = `https://loremflickr.com/800/600/${encodeURIComponent(searchQuery.toLowerCase())}`;
    return imageUrl;
  } catch {
    // Ultimate fallback
    return `https://picsum.photos/800/600?random=${Math.random()}`;
  }
}

// --- 3. REALISTIC HOTEL PRICING HELPER ---
function generateRealisticHotelPrice(budget, element = {}, index = 0) {
  const b = String(budget || '').toLowerCase();
  const tags = element.tags || {};
  const isGuesthouse = tags.tourism === 'guest_house' || tags.tourism === 'hostel' || tags.amenity === 'guesthouse';
  const stars = parseInt(tags.stars || '0', 10);
  const levels = parseInt(tags['building:levels'] || '0', 10);

  // Variation seed derived from coordinates or hotel index for unique, deterministic prices
  const latSeed = Math.abs(element.lat || index * 13.37 + 1);
  const lonSeed = Math.abs(element.lon || index * 7.11 + 2);
  const seed = Math.abs(Math.sin(latSeed * 1000 + lonSeed) * 1000);

  if (b.includes('cheap') || b.includes('budget')) {
    // Budget tier: ₹1,000 to ₹3,000 / night
    const base = isGuesthouse
      ? 1000 + (Math.round((seed % 600) / 50) * 50)
      : 1800 + (Math.round((seed % 800) / 100) * 100);
    const span = 400 + (Math.round((seed % 500) / 50) * 50);
    return `₹${base.toLocaleString('en-IN')} - ₹${(base + span).toLocaleString('en-IN')}`;
  }

  if (b.includes('luxury')) {
    // Luxury tier: ₹12,000 to ₹32,000 / night
    const isTopTier = stars >= 5 || levels > 8;
    const base = isTopTier
      ? 18000 + (Math.round((seed % 9000) / 500) * 500)
      : 12000 + (Math.round((seed % 6000) / 500) * 500);
    const span = 4000 + (Math.round((seed % 5000) / 500) * 500);
    return `₹${base.toLocaleString('en-IN')} - ₹${(base + span).toLocaleString('en-IN')}`;
  }

  // Standard / Moderate tier (Default): ₹3,500 to ₹7,500 / night
  const isHigherStar = stars >= 4 || levels > 5;
  const base = isHigherStar
    ? 5000 + (Math.round((seed % 2000) / 100) * 100)
    : 3500 + (Math.round((seed % 1800) / 100) * 100);
  const span = 1200 + (Math.round((seed % 1500) / 100) * 100);
  return `₹${base.toLocaleString('en-IN')} - ₹${(base + span).toLocaleString('en-IN')}`;
}

// --- 4. ENHANCED HOTEL FETCHER (with realistic pricing & amenities) ---
async function fetchRealHotels(lat, lng, budget, locationName) {
  console.log("🏨 Fetching hotels...");
  try {
    const radius = 5000; // Reduced to 5km radius for speed
    // More specific Overpass Query for tourism and amenity
    const query = `
      [out:json][timeout:60];
      (
        node["tourism"="hotel"](around:${radius},${lat},${lng});
        node["tourism"="guest_house"](around:${radius},${lat},${lng});
        node["amenity"="hotel"](around:${radius},${lat},${lng});
      );
      out body;
      >;
      out skel qt;
    `;

    const response = await fetch(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`);
    if (!response.ok) {
      throw new Error(`Overpass API error: ${response.status} ${response.statusText}`);
    }
    const data = await response.json();

    const hotelPromises = data.elements.slice(0, 8).map(async (element, index) => {
      const hotelName = element.tags.name || `${locationName} Hotel`;

      // Build a realistic address
      let address = element.tags['addr:street'] || '';
      if (element.tags['addr:city']) address += `, ${element.tags['addr:city']}`;
      if (element.tags['addr:country']) address += `, ${element.tags['addr:country']}`;
      if (!address) address = `Near ${locationName}`;

      // Calculate realistic price based on normalized budget and tags
      const pricePerNight = generateRealisticHotelPrice(budget, element, index);

      // Generate rating (4.0 to 4.8, slightly random)
      const rating = (4.0 + Math.random() * 0.8).toFixed(1);

      // Generate REAL image URLs
      const imageUrl = await fetchPlaceImage(hotelName, locationName, 'hotel');

      return {
        hotelName,
        address: address || `Near ${locationName}`,
        price: `${pricePerNight} per night`,
        imageUrl, // ✅ यहाँ valid URL होना चाहिए
        geoCoordinates: { lat: element.lat, lng: element.lon },
        rating,
        description: element.tags.description || `A comfortable hotel in ${locationName}`,
        amenities: ['Free WiFi', 'Parking', 'Breakfast']
      };
    });

    const hotels = await Promise.all(hotelPromises);
    console.log(`✅ Found ${hotels.length} enhanced hotels`);
    return hotels;
  } catch (error) {
    console.error("Hotel fetch error:", error);
    return [];
  }
}

// --- 4. ENHANCED PLACES FETCHER (with Wikipedia details) ---
async function fetchTouristPlaces(lat, lng, locationName) {
  console.log("🗺️ Fetching places...");
  try {
    const radius = 25000; // Increased to 25km for wider search
    // Broader, smarter query for attractions
    const query = `
      [out:json][timeout:60];
      (
        node["tourism"~"attraction|museum|gallery|viewpoint|castle|zoo|theme_park|monument|ruins"](around:${radius},${lat},${lng});
        node["historic"~"monument|castle|archaeological_site|ruins"](around:${radius},${lat},${lng});
        node["leisure"~"park|garden|nature_reserve"](around:${radius},${lat},${lng});
        way["tourism"~"attraction|museum|castle"](around:${radius},${lat},${lng});
        way["historic"~"monument|castle"](around:${radius},${lat},${lng});
      );
      out center;
      >;
      out skel qt;
    `;

    const response = await fetch(`https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`);
    if (!response.ok) {
      console.warn("Overpass API failed, will rely on AI knowledge");
      return [];
    }
    const data = await response.json();

    if (!data.elements || data.elements.length === 0) {
      console.warn("No places found nearby, AI will need to suggest real locations");
      return [];
    }

    const placePromises = data.elements.slice(0, 25).map(async (element) => {
      const placeName = element.tags.name || `${locationName} Point of Interest`;
      // Prioritize wikipedia tag which usually has "lang:Title" format
      const wikiTag = element.tags.wikipedia;

      // Fetch description from Wikipedia if available
      let details = element.tags.description || element.tags['description:en'] || 'A notable local attraction.';

      if (wikiTag) {
        try {
          // Extract title (e.g. "en:Eiffel Tower" -> "Eiffel Tower")
          // If it's just a title without prefix, use it as is.
          const title = wikiTag.includes(':') ? wikiTag.split(':')[1] : wikiTag;

          if (title) {
            const wikiResponse = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
            if (wikiResponse.ok) {
              const wikiData = await wikiResponse.json();
              if (wikiData.extract) {
                details = wikiData.extract;
              }
            }
          }
        } catch (e) {
          console.warn("Wikipedia fetch failed for", placeName, e);
        }
      }

      // Smart pricing based on type
      let ticketPricing = 'Free';
      if (element.tags.tourism === 'museum' || element.tags.tourism === 'zoo') {
        ticketPricing = '₹500-₹1500';
      } else if (element.tags.historic) {
        ticketPricing = '₹100-₹500';
      }

      // Calculate realistic best time
      const openingHours = element.tags.opening_hours;
      let bestTimeToVisit = '9:00 AM - 6:00 PM';
      if (openingHours && openingHours.includes('09:00-17:00')) bestTimeToVisit = 'Morning (Less crowd)';
      if (element.tags.leisure === 'park') bestTimeToVisit = 'Early Morning or Sunset';

      // Get image
      const imageUrl = await fetchPlaceImage(placeName, locationName, 'attraction');

      // Generate rating (4.2 to 4.9)
      const rating = (4.2 + Math.random() * 0.7).toFixed(1);

      return {
        placeName,
        details: details.substring(0, 150) + (details.length > 150 ? '...' : ''), // Truncate long descriptions
        imageUrl,
        geoCoordinates: { lat: element.lat, lng: element.lon },
        ticketPricing,
        rating,
        travelTime: `${Math.floor(Math.random() * 25) + 15} min from center`, // Simulated
        bestTimeToVisit
      };
    });

    const places = await Promise.all(placePromises);
    console.log(`✅ Found ${places.length} enhanced places`);
    return places;
  } catch (error) {
    console.error("Places fetch error:", error);
    return [];
  }
}

// --- 5. MAIN GENERATE TRIP FUNCTION (Enhanced) ---
export async function generateTripPlan(location, days, budget, traveler) {
  console.log("=".repeat(60));
  console.log("🚀 Generating Enhanced Trip for:", { location, days, budget, traveler });

  try {
    // 1. Geocode
    const geoData = await geocodeLocation(location);

    // 2. Fetch Data in Parallel (faster)
    const [hotels, allPlaces] = await Promise.all([
      fetchRealHotels(geoData.lat, geoData.lng, budget, location),
      fetchTouristPlaces(geoData.lat, geoData.lng, location)
    ]);

    // 3. Ensure minimum data (fallbacks)
    if (hotels.length < 3) {
      console.log("⚠️ Adding fallback hotels...");
      const fallbackData = getFallbackData(location, days, budget);

      // Add missing hotels from fallback
      while (hotels.length < 3) {
        const nextFallback = fallbackData.hotels[hotels.length] || fallbackData.hotels[0];
        // Ensure unique ID/key if possible, or just push
        hotels.push({
          ...nextFallback,
          hotelName: `${nextFallback.hotelName} (Recommended)`,
          imageUrl: await fetchPlaceImage(nextFallback.hotelName, location, 'hotel') // Try to fetch real image for fallback too
        });
      }
    }

    // 4. Create Smart Itinerary using Gemini AI for Day Planning
    const itinerary = await createSmartItinerary(allPlaces, hotels, days, location, traveler, budget);

    // 5. Fetch Destination Photo
    const photoUrl = await fetchPlaceImage(location, location, 'city');

    // 6. Final Result
    const result = {
      locationInfo: {
        ...geoData,
        photoUrl
      },
      hotels: hotels.slice(0, 5), // Top 5 hotels
      itinerary,
      generatedAt: new Date().toISOString()
    };

    console.log("✅ Trip Generated Successfully!");
    console.log("=".repeat(60));
    return result;

  } catch (error) {
    console.error("❌ Trip generation failed:", error);
    // Return a well-structured fallback
    return getFallbackData(location, days, budget);
  }
}

// --- 6. AI-POWERED SMART ITINERARY PLANNER ---
async function createSmartItinerary(places, hotels, days, location, traveler, budget) {
  // If we have Gemini, use it to intelligently group places by day
  const prompt = `
    Generate a highly detailed and optimized ${days}-day travel itinerary for a ${traveler} visiting ${location} with a ${budget} budget.
    ${traveler === 'Community' ? 'Special Instruction: This is an OPEN COMMUNITY group trip. Focus on activities that are group-friendly, socially engaging, and suitable for meeting new people (e.g., group tours, shared dinners, interactive events, safe public spaces).' : ''}
    
    The Output must be a valid JSON object.
    
    Here is a list of real landmarks we found in our database: ${places.length > 0 ? places.map(p => p.placeName).join(', ') : 'NONE FOUND'}.
    
    CRITICAL INSTRUCTIONS:
    1. If the list above is empty, you MUST use your own internal knowledge to provide REAL, FAMOUS tourist landmarks in ${location}. 
    2. USE ACTUAL NAMES ONLY. Every place name in your itinerary MUST be a real, recognizable place that a tourist would visit in ${location}. 
    3. NEVER use generic placeholders, index numbers, or labels like "Discovery", "Hub", or "Attraction" as names.
    4. Provide specific details, visit times, and costs in Indian Rupees (₹) for each real location.
    5. DYNAMIC DAILY BUDGET ("totalExpense") CALCULATION:
       You MUST calculate a realistic, dynamic "totalExpense" for each individual day in Indian Rupees (₹).
       DO NOT use the same generic budget for every day. Days with expensive ticketed attractions or paid activities must have higher budgets than days with free landmarks or relaxed exploration.
       To calculate "totalExpense" for each day:
       - Sum up all estimated entry fees/tickets for that day's specific places.
       - Add daily meals and local transport based on the user's selected budget tier (${budget}):
         * Cheap: add ~₹1,500 to ₹2,500 per day for street/local food & public transit.
         * Standard: add ~₹3,500 to ₹7,000 per day for cafe/restaurant dining & cabs.
         * Luxury: add ~₹12,000+ per day for fine dining & private car transfers.
       - Output the final total as a clean number or formatted string, e.g. "3,200", "5,400", "15,800".

    Example of desired placeName: "The Eiffel Tower", "Central Park", "Colosseum", "India Gate".

    Structure exactly like this:
    {
      "itinerary": [
        {
          "day": 1,
          "theme": "Theme Label",
          "area": "Main Area",
          "suggestedHotel": "${hotels[0]?.hotelName || 'Grand Hotel'}",
          "totalTime": "8h",
          "totalExpense": "4,200",
          "places": [
            {
              "placeName": "Actual Real Famous Landmark",
              "details": "Real description of why it's famous",
              "visitTime": "10:00 AM",
              "duration": "2h",
              "estimatedCost": "₹500",
              "nearbyTip": "Pro tip here"
            }
          ]
        }
      ]
    }
  `;

  try {
    if (!genAI) {
      throw new Error("Gemini API key not configured");
    }

    const generateWithModelFallback = async (promptText) => {
      const modelCandidates = ["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"];
      let lastErr;
      for (const modelName of modelCandidates) {
        try {
          const model = genAI.getGenerativeModel({
            model: modelName,
            generationConfig: { responseMimeType: "application/json" }
          });
          const res = await model.generateContent(promptText);
          return res.response.text();
        } catch (err) {
          lastErr = err;
          console.warn(`Model ${modelName} failed, trying next:`, err.message);
        }
      }
      throw lastErr;
    };

    const parseAiJson = (rawText) => {
      const cleaned = rawText.replace(/```json/gi, "").replace(/```/g, "").trim();
      const match = cleaned.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
      return JSON.parse(match ? match[0] : cleaned);
    };

    const text = await generateWithModelFallback(prompt);
    const data = parseAiJson(text);
    let aiItinerary = data.itinerary || data;

    // --- STRIKE 1: Placeholder Validation ---
    const hasPlaceholders = JSON.stringify(aiItinerary).toLowerCase().includes('local attraction') ||
      JSON.stringify(aiItinerary).toLowerCase().includes('activity 1');

    if (hasPlaceholders) {
      console.warn("Detected placeholders in AI response, retrying with stricter enforcement...");
      const retryPrompt = `${prompt}\n\nERROR: Your previous response contained generic names like "Local Attraction". 
      I REPEAT: DO NOT USE PLACEHOLDERS. Use ACTUAL FAMOUS NAMES of real landmarks in ${location} from your training data. 
      Example: If in Agra, use "Taj Mahal", not "Local Attraction".`;

      const retryText = await generateWithModelFallback(retryPrompt);
      const retryData = parseAiJson(retryText);
      aiItinerary = retryData.itinerary || retryData;
    }

    // Map AI suggestions back to our full place objects and enrich with AI details
    return aiItinerary.map(dayPlan => {
      // Calculate dynamic budget if AI didn't provide a valid numeric value
      let totalExpense = dayPlan.totalExpense;
      const parsedNum = parseInt(String(totalExpense || '').replace(/[^\d]/g, ''), 10);
      if (!totalExpense || isNaN(parsedNum) || parsedNum <= 0 || String(totalExpense).toLowerCase().includes('approx') || String(totalExpense).toLowerCase().includes('varies')) {
        const placesCost = (dayPlan.places || []).reduce((sum, p) => {
          const num = parseInt(String(p.estimatedCost || '').replace(/[^\d]/g, ''), 10);
          return sum + (isNaN(num) ? 0 : num);
        }, 0);
        const baseline = budget === 'Cheap' ? 2000 : budget === 'Luxury' ? 12000 : 4500;
        totalExpense = (placesCost + baseline).toLocaleString('en-IN');
      } else {
        totalExpense = parsedNum.toLocaleString('en-IN');
      }

      return {
        day: dayPlan.day,
        theme: dayPlan.theme,
        area: dayPlan.area || "Mixed",
        suggestedHotel: dayPlan.suggestedHotel || "Recommended Stay",
        totalTime: dayPlan.totalTime || "8h",
        totalExpense,
        places: dayPlan.places
          .map((p, idx) => {
            const original = places.find(orig => orig.placeName.toLowerCase() === p.placeName.toLowerCase());

            // If we still have a placeholder despite all warnings, let's at least name it after the city
            let finalName = p.placeName;
            if (finalName.toLowerCase().includes('local attraction')) {
              finalName = `${location} Landmark ${idx + 1}`;
            }

            return {
              placeName: finalName,
              details: original?.details || p.details || `Discover the amazing history and culture of ${finalName} in ${location}.`,
              imageUrl: original?.imageUrl || `https://loremflickr.com/800/600/${encodeURIComponent(finalName.toLowerCase())},landmark`,
              geoCoordinates: original?.geoCoordinates || { lat: 0, lng: 0 },
              ticketPricing: original?.ticketPricing || p.estimatedCost || 'Free',
              rating: original?.rating || (4.0 + Math.random() * 0.9).toFixed(1),
              travelTime: original?.travelTime || "20-30 min",
              bestTimeToVisit: original?.bestTimeToVisit || "Morning",
              visitTime: p.visitTime,
              duration: p.duration,
              estimatedCost: p.estimatedCost,
              nearbyTip: p.nearbyTip
            };
          })
      };
    });
  } catch (aiError) {
    console.log("AI planning failed, using default grouping", aiError);
    // Fallback to simple distribution
    return defaultItineraryGrouping(places, days, location, budget);
  }
}

// --- 7. DEFAULT ITINERARY GROUPING (Fallback) ---
function defaultItineraryGrouping(places, days, location, budget = 'Standard') {
  const placesPerDay = Math.max(3, Math.ceil(places.length / days));
  const itinerary = [];

  const fallbackTemplates = [
    [
      { suffix: 'Historic Old Quarter', details: `Guided morning walk through the heritage streets and iconic architecture of ${location}.`, visitTime: '09:30 AM', duration: '2.5h', ticketPricing: 'Free' },
      { suffix: 'Central Market & Bazaar', details: `Explore vibrant local crafts, spices, and traditional street food in ${location}.`, visitTime: '01:00 PM', duration: '2h', ticketPricing: '₹300' },
      { suffix: 'Sunset Viewpoint', details: `Take in panoramic evening views across the skyline of ${location}.`, visitTime: '05:30 PM', duration: '1.5h', ticketPricing: 'Free' }
    ],
    [
      { suffix: 'National Cultural Museum', details: `Discover regional history, art, and artifacts showcasing ${location}'s heritage.`, visitTime: '10:00 AM', duration: '2.5h', ticketPricing: '₹500' },
      { suffix: 'Artisan & Cafe District', details: `Relax at popular local cafes and browse boutique workshops in ${location}.`, visitTime: '01:30 PM', duration: '2h', ticketPricing: '₹600' },
      { suffix: 'Botanical Park & Promenade', details: `Evening stroll through scenic gardens and lively public squares in ${location}.`, visitTime: '05:00 PM', duration: '2h', ticketPricing: 'Free' }
    ],
    [
      { suffix: 'Heritage Landmark & Fort', details: `Visit one of ${location}'s signature historical sites with great photo spots.`, visitTime: '09:00 AM', duration: '3h', ticketPricing: '₹400' },
      { suffix: 'Traditional Culinary Experience', details: `Sample signature regional dishes and local specialties in ${location}.`, visitTime: '01:00 PM', duration: '2h', ticketPricing: '₹800' },
      { suffix: 'Evening Cultural Square', details: `Experience evening atmosphere, music, and local nightlife in ${location}.`, visitTime: '06:00 PM', duration: '2h', ticketPricing: 'Free' }
    ]
  ];

  for (let i = 0; i < days; i++) {
    const start = i * placesPerDay;
    const end = Math.min(start + placesPerDay, places.length);
    let dayPlaces = places.slice(start, end);

    if (dayPlaces.length === 0 && places.length > 0) {
      dayPlaces = [places[i % places.length]];
    }

    // Never return an empty stops list if both Gemini and Overpass returned 0 places
    if (dayPlaces.length === 0) {
      const template = fallbackTemplates[i % fallbackTemplates.length];
      dayPlaces = template.map((item) => ({
        placeName: `${location} ${item.suffix}`,
        details: item.details,
        imageUrl: `https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=800&auto=format&fit=crop&q=80`,
        geoCoordinates: { lat: 0, lng: 0 },
        ticketPricing: item.ticketPricing,
        estimatedCost: item.ticketPricing,
        rating: '4.5',
        travelTime: '20 min from center',
        bestTimeToVisit: item.visitTime,
        visitTime: item.visitTime,
        duration: item.duration
      }));
    }

    const placesCost = dayPlaces.reduce((sum, p) => {
      const num = parseInt(String(p.ticketPricing || p.estimatedCost || '').replace(/[^\d]/g, ''), 10);
      return sum + (isNaN(num) ? 0 : num);
    }, 0);
    const baseline = budget === 'Cheap' ? 2000 : budget === 'Luxury' ? 12000 : 4500;
    const totalExpense = (placesCost + baseline).toLocaleString('en-IN');

    itinerary.push({
      day: i + 1,
      theme: `Exploring ${location} - Part ${i + 1}`,
      area: location,
      totalTime: '8h',
      totalExpense,
      places: dayPlaces
    });
  }

  return itinerary;
}

// --- 8. FALLBACK DATA FUNCTION ---
function getFallbackData(location, days, budget) {
  const cityImage = `https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?q=80&w=800&auto=format&fit=crop`; // Beautiful mountain/landscape
  const hotelImage = `https://images.unsplash.com/photo-1566073771259-6a8506099945?q=80&w=800&auto=format&fit=crop`; // Generic luxury hotel
  const attractionImage = `https://images.unsplash.com/photo-1469474968028-56623f02e42e?q=80&w=800&auto=format&fit=crop`; // Generic nature attraction

  return {
    locationInfo: {
      lat: 40.7128,
      lng: -74.0060,
      displayName: location,
      type: 'city',
      photoUrl: cityImage
    },
    hotels: [
      {
        hotelName: `${location} Grand Hotel`,
        address: `123 Main Street, ${location}`,
        price: getPriceForBudget(budget, 0),
        imageUrl: hotelImage,
        geoCoordinates: { lat: 40.7128, lng: -74.0060 },
        rating: '4.5',
        description: 'Comfortable accommodation with modern amenities'
      },
      {
        hotelName: `${location} Plaza Hotel`,
        address: `456 Central Avenue, ${location}`,
        price: getPriceForBudget(budget, 1),
        imageUrl: hotelImage,
        geoCoordinates: { lat: 40.7589, lng: -73.9851 },
        rating: '4.3',
        description: 'Central location with excellent service'
      },
      {
        hotelName: `${location} Boutique Inn`,
        address: `789 Tourist Road, ${location}`,
        price: getPriceForBudget(budget, 2),
        imageUrl: hotelImage,
        geoCoordinates: { lat: 40.7489, lng: -73.9680 },
        rating: '4.2',
        description: 'Charming boutique hotel experience'
      }
    ],
    itinerary: Array.from({ length: days }, (_, i) => {
      const placesCost = (i % 2 === 0) ? 2800 : 1600;
      const baseline = budget === 'Cheap' ? 2000 : budget === 'Luxury' ? 12000 : 4500;
      return {
        day: i + 1,
        theme: `Day ${i + 1} Discovery`,
        area: 'Downtown',
        totalTime: '8h',
        totalExpense: (placesCost + baseline).toLocaleString('en-IN'),
        places: [
        {
          placeName: `${location} Central Hub`,
          details: 'The beating heart of the city.',
          imageUrl: attractionImage,
          geoCoordinates: { lat: 40.7829, lng: -73.9654 },
          visitTime: '10:00 AM',
          duration: '2h',
          estimatedCost: '₹800',
          nearbyTip: 'Great local coffee shops are just around the corner.',
          rating: '4.5',
          travelTime: '15 min'
        },
        {
          placeName: `${location} Cultural Museum`,
          details: 'A deep dive into local heritage.',
          imageUrl: attractionImage,
          geoCoordinates: { lat: 40.7614, lng: -73.9776 },
          visitTime: '1:00 PM',
          duration: '3h',
          estimatedCost: '₹2000',
          nearbyTip: 'The rooftop terrace has the best views.',
          rating: '4.3',
          travelTime: '20 min'
        }
      ]
    };
  }),
    generatedAt: new Date().toISOString()
  };
}

// --- 9. PRICE HELPER ---
function getPriceForBudget(budget, index = 0) {
  const b = String(budget || '').toLowerCase();
  if (b.includes('cheap') || b.includes('budget')) {
    const prices = ['₹1,400 - ₹2,200', '₹1,800 - ₹2,700', '₹1,100 - ₹1,800'];
    return `${prices[index % prices.length]} per night`;
  }
  if (b.includes('luxury')) {
    const prices = ['₹14,000 - ₹22,000', '₹18,000 - ₹28,000', '₹24,000 - ₹35,000'];
    return `${prices[index % prices.length]} per night`;
  }
  // Standard / default
  const prices = ['₹3,800 - ₹5,400', '₹4,600 - ₹6,800', '₹5,500 - ₹7,800'];
  return `${prices[index % prices.length]} per night`;
}