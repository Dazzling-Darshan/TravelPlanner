export const FALLBACK_TRIP_IMAGE =
    'https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=800&auto=format&fit=crop&q=80';
export const LOCAL_FALLBACK_IMAGE = '/hotels/luxury.png';

/**
 * Resolves the best available thumbnail URL for a trip, falling back to Unsplash.
 */
export const getTripThumbnail = (trip, preferredImage = null) => {
    const candidates = [
        preferredImage,
        trip?.tripData?.locationInfo?.photoUrl,
        trip?.tripData?.hotels?.[0]?.imageUrl,
        trip?.selectedHotel?.imageUrl,
    ];
    return (
        candidates.find(
            (url) => typeof url === 'string' && (url.startsWith('http') || url.startsWith('/'))
        ) || FALLBACK_TRIP_IMAGE
    );
};

/**
 * Steps through fallback image sources on load error without looping.
 */
export const handleThumbnailError = (e, trip) => {
    const img = e.currentTarget;
    const hotelUrl = trip?.tripData?.hotels?.[0]?.imageUrl;
    const step = img.dataset.fallbackStep || '0';

    if (step === '0' && hotelUrl && hotelUrl.startsWith('http') && img.src !== hotelUrl) {
        img.dataset.fallbackStep = '1';
        img.src = hotelUrl;
        return;
    }

    if (step !== '2' && img.src !== FALLBACK_TRIP_IMAGE) {
        img.dataset.fallbackStep = '2';
        img.src = FALLBACK_TRIP_IMAGE;
        return;
    }

    img.onerror = null;
    img.src = LOCAL_FALLBACK_IMAGE;
};

