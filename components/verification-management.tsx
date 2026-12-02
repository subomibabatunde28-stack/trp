
"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Verification = {
  id: string;
  user_id: string;
  account_type: "landlord" | "agent";
  document_type: string;
  document_path: string;
  agency_authorisation_path: string | null;
  status: "pending" | "approved" | "rejected";
  admin_notes: string | null;
  submitted_at: string;
};

export default function VerificationManagement() {
  const [applications, setApplications] = useState<Verification[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState("");
  const [openingId, setOpeningId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadApplications = useCallback(async () => {
    setLoading(true);
    setError("");

    const { data, error: queryError } = await supabase
      .from("identity_verifications")
      .select(
        "id, user_id, account_type, document_type, document_path, agency_authorisation_path, status, admin_notes, submitted_at"
      )
      .order("submitted_at", { ascending: false });

    if (queryError) {
      setError(queryError.message);
    } else {
      setApplications((data || []) as Verification[]);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  async function openDocument(path: string, key: string) {
    setOpeningId(key);
    setError("");

    try {
      const { data, error: storageError } = await supabase.storage
        .from("identity-documents")
        .createSignedUrl(path, 60);

      if (storageError) throw storageError;

      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to open this document."
      );
    } finally {
      setOpeningId("");
    }
  }

  async function reviewApplication(
    application: Verification,
    newStatus: "approved" | "rejected"
  ) {
    const adminNote = notes[application.id]?.trim() || "";

    if (newStatus === "rejected" && !adminNote) {
      setError("Please provide a reason before rejecting an application.");
      return;
    }

    if (
      newStatus === "approved" &&
      application.account_type === "agent" &&
      !application.agency_authorisation_path
    ) {
      setError(
        "This agent has not submitted proof of authorisation. Approval is blocked."
      );
      return;
    }

    const action = newStatus === "approved" ? "approve" : "reject";

    if (!window.confirm(`Are you sure you want to ${action} this application?`)) {
      return;
    }

    setUpdatingId(application.id);
    setError("");
    setNotice("");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;
      if (!authData.user) throw new Error("Your admin session has expired.");

      const { data: updatedRows, error: updateError } = await supabase
        .from("identity_verifications")
        .update({
          status: newStatus,
          admin_notes: adminNote || null,
          reviewed_at: new Date().toISOString(),
          reviewed_by: authData.user.id,
        })
        .eq("id", application.id)
        .eq("status", "pending")
        .select("id");

      if (updateError) throw updateError;

      if (!updatedRows || updatedRows.length === 0) {
        throw new Error(
          "This application was not updated. Refresh the list and try again."
        );
      }

      const { error: profileError } = await supabase
        .from("profiles")
        .update({ verification_status: newStatus })
        .eq("id", application.user_id);

      if (profileError) {
        throw new Error(
          `Application status was updated, but the profile status could not be updated: ${profileError.message}`
        );
      }

      setApplications((current) =>
        current.map((item) =>
          item.id === application.id
            ? {
                ...item,
                status: newStatus,
                admin_notes: adminNote || null,
              }
            : item
        )
      );

      setNotice(
        newStatus === "approved"
          ? "Verification approved. The account can now upload properties."
          : "Verification rejected. The applicant can submit a new application."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to review this application."
      );
      await loadApplications();
    } finally {
      setUpdatingId("");
    }
  }

  const filteredApplications =
    filter === "all"
      ? applications
      : applications.filter((item) => item.status === filter);

  const pendingCount = applications.filter(
    (item) => item.status === "pending"
  ).length;

  const approvedCount = applications.filter(
    (item) => item.status === "approved"
  ).length;

  const rejectedCount = applications.filter(
    (item) => item.status === "rejected"
  ).length;

  function formatDate(value: string) {
    return new Date(value).toLocaleString("en-NG", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  function documentLabel(value: string) {
    const labels: Record<string, string> = {
      nin: "National Identification Number",
      international_passport: "International Passport",
      drivers_license: "Driver's Licence",
      voters_card: "Voter's Card",
    };

    return labels[value] || value;
  }

  return (
    <section className="admin-verification-section">
      <div className="admin-verification-heading">
        <div>
          <span className="dashboard-eyebrow">TRUST & SAFETY</span>
          <h2>Identity verification</h2>
          <p>
            Review identity documents and verify landlords and agents before
            they list properties.
          </p>
        </div>

        <button
          className="admin-refresh"
          onClick={loadApplications}
          disabled={loading}
        >
          {loading ? "Refreshing..." : "Refresh applications"}
        </button>
      </div>

      <div className="admin-verification-stats">
        <div>
          <span>Applications</span>
          <strong>{applications.length}</strong>
        </div>
        <div>
          <span>Pending review</span>
          <strong>{pendingCount}</strong>
        </div>
        <div>
          <span>Approved</span>
          <strong>{approvedCount}</strong>
        </div>
        <div>
          <span>Rejected</span>
          <strong>{rejectedCount}</strong>
        </div>
      </div>

      {error && <div className="admin-message admin-error">{error}</div>}
      {notice && <div className="admin-message admin-success">{notice}</div>}

      <div className="admin-verification-filters">
        {["pending", "approved", "rejected", "all"].map((status) => (
          <button
            key={status}
            className={filter === status ? "active" : ""}
            onClick={() => setFilter(status)}
          >
            {status === "all"
              ? "All applications"
              : status.charAt(0).toUpperCase() + status.slice(1)}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="admin-empty">Loading verification applications...</div>
      ) : filteredApplications.length === 0 ? (
        <div className="admin-empty">
          <h3>No applications found</h3>
          <p>Applications in this category will appear here.</p>
        </div>
      ) : (
        <div className="admin-verification-list">
          {filteredApplications.map((application) => (
            <article className="admin-verification-card" key={application.id}>
              <div className="admin-verification-card-heading">
                <div>
                  <span className="admin-property-type">
                    {application.account_type}
                  </span>
                  <h3>{documentLabel(application.document_type)}</h3>
                  <p>Applicant ID: {application.user_id}</p>
                  <p>Submitted: {formatDate(application.submitted_at)}</p>
                </div>

                <span
                  className={`my-property-status status-${application.status}`}
                >
                  {application.status}
                </span>
              </div>

              <div className="admin-property-actions">
                <button
                  className="admin-refresh"
                  onClick={() =>
                    openDocument(application.document_path, `${application.id}-identity`)
                  }
                  disabled={openingId === `${application.id}-identity`}
                >
                  {openingId === `${application.id}-identity`
                    ? "Opening..."
                    : "View identity document"}
                </button>

                {application.account_type === "agent" && (
                  <button
                    className="admin-refresh"
                    disabled={
                      !application.agency_authorisation_path ||
                      openingId === `${application.id}-authorisation`
                    }
                    onClick={() => {
                      if (application.agency_authorisation_path) {
                        openDocument(
                          application.agency_authorisation_path,
                          `${application.id}-authorisation`
                        );
                      }
                    }}
                  >
                    {openingId === `${application.id}-authorisation`
                      ? "Opening..."
                      : application.agency_authorisation_path
                      ? "View authorisation proof"
                      : "Authorisation proof not submitted"}
                  </button>
                )}
              </div>

              {application.admin_notes && (
                <div className="admin-verification-existing-note">
                  <strong>Previous review note</strong>
                  <p>{application.admin_notes}</p>
                </div>
              )}

              {application.status === "pending" && (
                <div className="admin-verification-review">
                  <label htmlFor={`verification-note-${application.id}`}>
                    Admin review note
                  </label>

                  <textarea
                    id={`verification-note-${application.id}`}
                    rows={3}
                    value={notes[application.id] || ""}
                    onChange={(event) =>
                      setNotes((current) => ({
                        ...current,
                        [application.id]: event.target.value,
                      }))
                    }
                    placeholder="Add a reason if rejecting, or optional review notes..."
                  />

                  <div className="admin-property-actions">
                    <button
                      className="admin-approve"
                      disabled={updatingId === application.id}
                      onClick={() =>
                        reviewApplication(application, "approved")
                      }
                    >
                      {updatingId === application.id
                        ? "Updating..."
                        : "Approve verification"}
                    </button>

                    <button
                      className="admin-reject"
                      disabled={updatingId === application.id}
                      onClick={() =>
                        reviewApplication(application, "rejected")
                      }
                    >
                      {updatingId === application.id
                        ? "Updating..."
                        : "Reject application"}
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      <p className="admin-verification-privacy">
        Identity and authorisation documents are stored privately. Document
        links expire after 60 seconds. Only authorised administrators should
        review them.
      </p>
    </section>
  );
}
