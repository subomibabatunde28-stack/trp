
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type SharingMode = "work" | "viewing";

export default function LiveLocationTracker() {
  const [userId, setUserId] = useState<string | null>(null);
  const [accountType, setAccountType] = useState<string | null>(null);
  const [mode, setMode] = useState<SharingMode>("work");
  const [sharing, setSharing] = useState(false);
  const [status, setStatus] = useState("Location sharing is off");
  const [error, setError] = useState("");
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [minimized, setMinimized] = useState(false);

  const watchId = useRef<number | null>(null);
  const lastUpdate = useRef(0);
  const activeUser = useRef<string | null>(null);

  const stopWatching = useCallback(() => {
    if (watchId.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    }
  }, []);

  const stopSharing = useCallback(async () => {
    stopWatching();

    sessionStorage.removeItem("trp-location-consent");
    sessionStorage.removeItem("trp-location-mode");

    const currentUser = activeUser.current;

    if (currentUser) {
      const { error: deleteError } = await supabase
        .from("live_locations")
        .delete()
        .eq("user_id", currentUser);

      if (deleteError) {
        setError("Could not remove your shared location. Please try again.");
      }
    }

    activeUser.current = null;
    setSharing(false);
    setStatus("Location sharing is off");
    setError("");
    setShowConfirmation(false);
  }, [stopWatching]);

  const startSharing = useCallback(
    (id: string, selectedMode: SharingMode) => {
      if (!navigator.geolocation) {
        setError("Your browser does not support location sharing.");
        return;
      }

      stopWatching();
      setError("");
      setStatus("Requesting location permission...");

      navigator.geolocation.getCurrentPosition(
        () => {
          activeUser.current = id;
          setMode(selectedMode);

          sessionStorage.setItem("trp-location-consent", "true");
          sessionStorage.setItem("trp-location-mode", selectedMode);

          setSharing(true);
          setStatus("Sharing your live location");
          setShowConfirmation(false);
          setMinimized(false);
          lastUpdate.current = 0;

          watchId.current = navigator.geolocation.watchPosition(
            async (position) => {
              const now = Date.now();

              if (now - lastUpdate.current < 10000) return;
              lastUpdate.current = now;

              const { latitude, longitude, accuracy } = position.coords;

              const { error: saveError } = await supabase
                .from("live_locations")
                .upsert(
                  {
                    user_id: id,
                    latitude,
                    longitude,
                    accuracy,
                    is_sharing: true,
                    sharing_mode: selectedMode,
                    last_updated_at: new Date().toISOString(),
                  },
                  { onConflict: "user_id" }
                );

              if (saveError) {
                setError("Could not update your location. Please try again.");
              } else {
                setStatus("Your location is being shared with TRP admins");
                setError("");
              }
            },
            (locationError) => {
              setError(
                locationError.code === 1
                  ? "Location permission was denied. Allow location access in your browser settings."
                  : "Unable to get your location. Please check your device settings."
              );
              setStatus("Location sharing paused");
              stopWatching();
              sessionStorage.removeItem("trp-location-consent");
              sessionStorage.removeItem("trp-location-mode");
              setSharing(false);
              activeUser.current = null;
            },
            {
              enableHighAccuracy: true,
              maximumAge: 10000,
              timeout: 20000,
            }
          );
        },
        (locationError) => {
          setError(
            locationError.code === 1
              ? "You must allow location permission to share your location."
              : "We couldn't access your location. Please try again."
          );
          setStatus("Location sharing is off");
        },
        {
          enableHighAccuracy: true,
          timeout: 20000,
          maximumAge: 10000,
        }
      );
    },
    [stopWatching]
  );

  useEffect(() => {
    let mounted = true;

    const loadUser = async (id: string | null) => {
      if (!id) {
        stopWatching();
        activeUser.current = null;
        sessionStorage.removeItem("trp-location-consent");
        sessionStorage.removeItem("trp-location-mode");
        setUserId(null);
        setAccountType(null);
        setSharing(false);
        setShowConfirmation(false);
        return;
      }

      const { data } = await supabase
        .from("profiles")
        .select("account_type")
        .eq("id", id)
        .maybeSingle();

      if (!mounted) return;

      setUserId(id);
      setAccountType(data?.account_type ?? null);

      if (
        data?.account_type === "landlord" ||
        data?.account_type === "agent"
      ) {
        const consent = sessionStorage.getItem("trp-location-consent");
        const savedMode =
          sessionStorage.getItem("trp-location-mode") === "viewing"
            ? "viewing"
            : "work";

        if (consent === "true") {
          startSharing(id, savedMode);
        }
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      if (mounted) loadUser(data.session?.user.id ?? null);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      loadUser(session?.user.id ?? null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
      stopWatching();
    };
  }, [startSharing, stopWatching]);

  if (
    !userId ||
    (accountType !== "landlord" && accountType !== "agent")
  ) {
    return null;
  }

  if (minimized) {
    return (
      <button
        type="button"
        className="trp-location-minimized"
        onClick={() => setMinimized(false)}
        aria-label="Open location sharing panel"
      >
        <span className={sharing ? "trp-location-dot active" : "trp-location-dot"} />
        {sharing ? "Location sharing active" : "Location sharing"}
        <span aria-hidden="true">＋</span>
      </button>
    );
  }

  return (
    <div className="trp-location-control">
      <div className="trp-location-heading">
        <span className={sharing ? "trp-location-dot active" : "trp-location-dot"} />
        <strong>Safety Location Sharing</strong>

        <button
          type="button"
          className="trp-location-minimize-button"
          onClick={() => setMinimized(true)}
          aria-label="Minimize location sharing panel"
          title="Minimize"
        >
          −
        </button>
      </div>

      <p className="trp-location-description">
        Share your location with authorised TRP administrators while working
        or attending a property viewing. Sharing is optional and you can stop
        at any time.
      </p>

      <label className="trp-location-label" htmlFor="trp-sharing-mode">
        Sharing purpose
      </label>

      <select
        id="trp-sharing-mode"
        className="trp-location-select"
        value={mode}
        disabled={sharing}
        onChange={(event) => setMode(event.target.value as SharingMode)}
      >
        <option value="work">Work-time location</option>
        <option value="viewing">Property viewing / inspection</option>
      </select>

      <div className="trp-location-status">{status}</div>

      {error && <p className="trp-location-error">{error}</p>}

      {!sharing ? (
        <button
          type="button"
          className="trp-location-start"
          onClick={() => {
            setError("");
            setShowConfirmation(true);
          }}
        >
          Start Location Sharing
        </button>
      ) : (
        <button
          type="button"
          className="trp-location-stop"
          onClick={stopSharing}
        >
          Stop Location Sharing
        </button>
      )}

      {showConfirmation && !sharing && (
        <div className="trp-location-confirm">
          <strong>Are you sure?</strong>
          <p>
            Do you want to share your live device location with authorised
            TRP administrators? Your location will be shared while sharing
            remains active.
          </p>

          <div className="trp-location-confirm-actions">
            <button
              type="button"
              className="trp-location-start"
              onClick={() => startSharing(userId, mode)}
            >
              Yes, Start Sharing
            </button>

            <button
              type="button"
              className="trp-location-cancel"
              onClick={() => setShowConfirmation(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <small className="trp-location-note">
        Location sharing requires your browser's permission. It may pause if
        your browser closes or your device goes to sleep.
      </small>
    </div>
  );
}
