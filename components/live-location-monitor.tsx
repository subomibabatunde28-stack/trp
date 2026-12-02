
"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type LiveLocation = {
  user_id: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  sharing_mode: "work" | "viewing";
  sharing_started_at: string;
  last_updated_at: string;
  profile?: {
    full_name: string | null;
    email: string | null;
    phone: string | null;
    account_type: string | null;
    agency_name: string | null;
  };
};

export default function LiveLocationMonitor() {
  const [locations, setLocations] = useState<LiveLocation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadLocations = useCallback(async () => {
    setLoading(true);

    const cutoff = new Date(
      Date.now() - 2 * 60 * 1000
    ).toISOString();

    const { data, error: locationError } = await supabase
      .from("live_locations")
      .select(
        "user_id, latitude, longitude, accuracy, sharing_mode, sharing_started_at, last_updated_at"
      )
      .eq("is_sharing", true)
      .gte("last_updated_at", cutoff)
      .order("last_updated_at", { ascending: false });

    if (locationError) {
      const message = [
        `Message: ${locationError.message || "Not provided"}`,
        `Code: ${locationError.code || "Not provided"}`,
        `Details: ${locationError.details || "Not provided"}`,
        `Hint: ${locationError.hint || "Not provided"}`,
        `Error: ${String(locationError)}`,
      ].join(" | ");

      setError(message);
      setLoading(false);
      return;
    }

    const rows = (data ?? []) as Omit<LiveLocation, "profile">[];
    const userIds = rows.map((item) => item.user_id);

    if (userIds.length === 0) {
      setLocations([]);
      setSelectedId(null);
      setError("");
      setLoading(false);
      return;
    }

    const { data: profiles, error: profileError } = await supabase
      .from("profiles")
      .select("id, full_name, email, phone, account_type, agency_name")
      .in("id", userIds);

    if (profileError) {
      setError(
        `Profile error: ${profileError.message || "Unable to load profiles"}`
      );
    } else {
      setError("");
    }

    const combined = rows.map((location) => ({
      ...location,
      profile: profiles?.find(
        (profile) => profile.id === location.user_id
      ),
    }));

    setLocations(combined);

    setSelectedId((current) =>
      current && combined.some((item) => item.user_id === current)
        ? current
        : combined[0]?.user_id ?? null
    );

    setLoading(false);
  }, []);

  useEffect(() => {
    loadLocations();

    const interval = window.setInterval(() => {
      loadLocations();
    }, 10000);

    const channel = supabase
      .channel("trp-admin-live-locations")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "live_locations",
        },
        () => {
          loadLocations();
        }
      )
      .subscribe();

    return () => {
      window.clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [loadLocations]);

  const selected = locations.find(
    (location) => location.user_id === selectedId
  );

  const mapUrl = selected
    ? `https://www.openstreetmap.org/?mlat=${selected.latitude}&mlon=${selected.longitude}#map=16/${selected.latitude}/${selected.longitude}`
    : "";

  const embedUrl = selected
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${
        selected.longitude - 0.01
      }%2C${selected.latitude - 0.01}%2C${
        selected.longitude + 0.01
      }%2C${selected.latitude + 0.01}&layer=mapnik&marker=${
        selected.latitude
      }%2C${selected.longitude}`
    : "";

  return (
    <section className="trp-live-monitor">
      <div className="trp-live-monitor-header">
        <div>
          <span className="trp-live-monitor-eyebrow">
            SAFETY MONITORING
          </span>

          <h2>Live Landlord &amp; Agent Locations</h2>

          <p>
            View the latest locations voluntarily shared by landlords
            and agents.
          </p>
        </div>

        <span className="trp-live-count">
          {locations.length} sharing
        </span>
      </div>

      {error && (
        <div className="trp-live-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <p className="trp-live-empty">
          Loading live locations...
        </p>
      ) : locations.length === 0 && !error ? (
        <div className="trp-live-empty">
          <strong>No active location shares</strong>

          <p>
            No landlords or agents have shared a recent location.
            Locations older than two minutes are treated as inactive.
          </p>
        </div>
      ) : (
        <div className="trp-live-grid">
          {locations.length > 0 && (
            <>
              <div className="trp-live-people">
                {locations.map((location) => (
                  <button
                    type="button"
                    key={location.user_id}
                    className={`trp-live-person ${
                      selectedId === location.user_id
                        ? "selected"
                        : ""
                    }`}
                    onClick={() =>
                      setSelectedId(location.user_id)
                    }
                  >
                    <span className="trp-live-person-top">
                      <strong>
                        {location.profile?.full_name || "TRP User"}
                      </strong>

                      <span className="trp-live-online-dot" />
                    </span>

                    <span className="trp-live-person-meta">
                      {location.profile?.account_type || "Account"}

                      {location.profile?.agency_name
                        ? ` · ${location.profile.agency_name}`
                        : ""}
                    </span>

                    <span className="trp-live-person-mode">
                      {location.sharing_mode === "viewing"
                        ? "Property viewing / inspection"
                        : "Work-time location"}
                    </span>

                    <span className="trp-live-person-time">
                      Updated{" "}
                      {new Date(
                        location.last_updated_at
                      ).toLocaleTimeString()}
                    </span>
                  </button>
                ))}
              </div>

              {selected && (
                <div className="trp-live-map-panel">
                  <div className="trp-live-map-details">
                    <div>
                      <strong>
                        {selected.profile?.full_name || "TRP User"}
                      </strong>

                      <p>
                        {selected.profile?.email || "Email unavailable"}
                      </p>

                      <p>
                        {selected.profile?.phone || "Phone unavailable"}
                      </p>
                    </div>

                    <span className="trp-live-active-label">
                      LIVE
                    </span>
                  </div>

                  <iframe
                    title="Shared user location map"
                    src={embedUrl}
                    className="trp-live-map"
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />

                  <div className="trp-live-coordinates">
                    <span>
                      Latitude: {selected.latitude.toFixed(6)}
                    </span>

                    <span>
                      Longitude: {selected.longitude.toFixed(6)}
                    </span>

                    {selected.accuracy !== null && (
                      <span>
                        Accuracy: approximately{" "}
                        {Math.round(selected.accuracy)}m
                      </span>
                    )}
                  </div>

                  <a
                    href={mapUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="trp-live-map-link"
                  >
                    Open location in OpenStreetMap
                  </a>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <button
        type="button"
        className="trp-live-map-link"
        onClick={loadLocations}
        disabled={loading}
      >
        {loading ? "Refreshing..." : "Refresh locations"}
      </button>

      <p className="trp-live-disclaimer">
        This monitor displays voluntarily shared locations. Browser
        sharing may pause when a device sleeps or its browser closes.
        It is not a guaranteed continuous tracking service.
      </p>
    </section>
  );
}
