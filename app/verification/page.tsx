
"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";
import { supabase } from "@/lib/supabase";

type Verification = {
  id: string;
  account_type: "landlord" | "agent";
  document_type: string;
  status: "pending" | "approved" | "rejected";
  admin_notes: string | null;
  submitted_at: string;
};

const documentTypes = [
  { value: "nin", label: "National Identification Number (NIN)" },
  { value: "international_passport", label: "International Passport" },
  { value: "drivers_license", label: "Driver's Licence" },
  { value: "voters_card", label: "Voter's Card" },
];

export default function VerificationPage() {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [userId, setUserId] = useState("");
  const [accountType, setAccountType] = useState("");
  const [documentType, setDocumentType] = useState("nin");
  const [identityFile, setIdentityFile] = useState<File | null>(null);
  const [authorisationFile, setAuthorisationFile] = useState<File | null>(null);
  const [verification, setVerification] = useState<Verification | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    async function loadPage() {
      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError || !authData.user) {
          setError("Please log in to access identity verification.");
          return;
        }

        setUserId(authData.user.id);

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("account_type")
          .eq("id", authData.user.id)
          .single();

        if (profileError) throw profileError;

        setAccountType(profile.account_type);

        if (!["landlord", "agent"].includes(profile.account_type)) {
          setError(
            "Identity verification is currently available to landlord and agent accounts."
          );
          return;
        }

        const { data, error: verificationError } = await supabase
          .from("identity_verifications")
          .select(
            "id, account_type, document_type, status, admin_notes, submitted_at"
          )
          .eq("user_id", authData.user.id)
          .order("submitted_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (verificationError) throw verificationError;
        setVerification(data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load verification details."
        );
      } finally {
        setLoading(false);
      }
    }

    loadPage();
  }, []);

  function validateFile(file: File, label: string) {
    if (file.size > 5 * 1024 * 1024) {
      throw new Error(`${label} must not exceed 5 MB.`);
    }

    if (
      !["image/jpeg", "image/png", "application/pdf"].includes(file.type)
    ) {
      throw new Error(`${label}: only JPG, PNG and PDF files are allowed.`);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!identityFile) {
      setError("Please select your identity document.");
      return;
    }

    if (accountType === "agent" && !authorisationFile) {
      setError("Agents must upload proof of authorisation.");
      return;
    }

    try {
      validateFile(identityFile, "Identity document");

      if (accountType === "agent" && authorisationFile) {
        validateFile(authorisationFile, "Authorisation document");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid document.");
      return;
    }

    setSubmitting(true);

    const uploadedPaths: string[] = [];

    try {
      async function uploadFile(file: File) {
        const extension = file.name.split(".").pop()?.toLowerCase() || "pdf";
        const path = `${userId}/${crypto.randomUUID()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from("identity-documents")
          .upload(path, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: file.type,
          });

        if (uploadError) throw uploadError;

        uploadedPaths.push(path);
        return path;
      }

      const identityPath = await uploadFile(identityFile);

      let authorisationPath: string | null = null;

      if (accountType === "agent" && authorisationFile) {
        authorisationPath = await uploadFile(authorisationFile);
      }

      const { data, error: insertError } = await supabase
        .from("identity_verifications")
        .insert({
          user_id: userId,
          account_type: accountType,
          document_type: documentType,
          document_path: identityPath,
          agency_authorisation_path: authorisationPath,
          status: "pending",
        })
        .select(
          "id, account_type, document_type, status, admin_notes, submitted_at"
        )
        .single();

      if (insertError) throw insertError;

      setVerification(data);
      setIdentityFile(null);
      setAuthorisationFile(null);
      setSuccess(
        "Your verification documents have been submitted successfully."
      );

      const identityInput = document.getElementById(
        "identityFile"
      ) as HTMLInputElement | null;
      const authorisationInput = document.getElementById(
        "authorisationFile"
      ) as HTMLInputElement | null;

      if (identityInput) identityInput.value = "";
      if (authorisationInput) authorisationInput.value = "";
    } catch (err) {
      if (uploadedPaths.length > 0) {
        await supabase.storage
          .from("identity-documents")
          .remove(uploadedPaths);
      }

      setError(
        err instanceof Error
          ? err.message
          : "Submission failed. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const statusClass = verification?.status || "";

  return (
    <>
      <Navbar />

      <main className="verification-page">
        <section className="verification-hero">
          <span className="verification-eyebrow">TRP TRUST & SAFETY</span>
          <h1>Verify your identity</h1>
          <p>
            Help tenants rent with confidence. Complete identity verification
            before listing properties on Trusted Rental Property.
          </p>
        </section>

        <section className="verification-container">
          {loading ? (
            <div className="verification-message">
              Loading your verification details...
            </div>
          ) : error && !userId ? (
            <div className="verification-message verification-error">
              {error}
              <p>
                <Link href="/login">Go to login</Link>
              </p>
            </div>
          ) : error &&
            accountType &&
            !["landlord", "agent"].includes(accountType) ? (
            <div className="verification-message verification-error">
              {error}
            </div>
          ) : (
            <>
              {verification && (
                <div className={`verification-status ${statusClass}`}>
                  <div>
                    <span className="verification-status-label">
                      CURRENT STATUS
                    </span>
                    <h2>
                      {verification.status === "pending"
                        ? "Verification under review"
                        : verification.status === "approved"
                        ? "Identity verified"
                        : "Verification needs attention"}
                    </h2>
                    <p>
                      {verification.status === "pending"
                        ? "Our team is reviewing your submitted document."
                        : verification.status === "approved"
                        ? "Your identity has been approved. You can now list properties."
                        : verification.admin_notes ||
                          "Please review the feedback and submit your verification again."}
                    </p>
                  </div>
                  <span className="verification-status-pill">
                    {verification.status.toUpperCase()}
                  </span>
                </div>
              )}

              {success && (
                <div className="verification-alert success">{success}</div>
              )}

              {error && (
                <div className="verification-alert error">{error}</div>
              )}

              {(!verification || verification.status === "rejected") && (
                <div className="verification-card">
                  <div className="verification-card-heading">
                    <span>IDENTITY DOCUMENTS</span>
                    <h2>Submit your documents</h2>
                    <p>
                      Accepted formats: JPG, PNG and PDF. Maximum size: 5 MB
                      per document.
                    </p>
                  </div>

                  <form onSubmit={handleSubmit}>
                    <label htmlFor="documentType">Identity document type</label>
                    <select
                      id="documentType"
                      value={documentType}
                      onChange={(e) => setDocumentType(e.target.value)}
                    >
                      {documentTypes.map((document) => (
                        <option key={document.value} value={document.value}>
                          {document.label}
                        </option>
                      ))}
                    </select>

                    <label htmlFor="identityFile">
                      Upload identity document
                    </label>
                    <input
                      id="identityFile"
                      type="file"
                      accept=".jpg,.jpeg,.png,.pdf"
                      onChange={(e) =>
                        setIdentityFile(e.target.files?.[0] || null)
                      }
                      required
                    />

                    {identityFile && (
                      <p className="verification-file-name">
                        Selected: {identityFile.name}
                      </p>
                    )}

                    {accountType === "agent" && (
                      <div className="verification-authorisation">
                        <label htmlFor="authorisationFile">
                          Proof of agency authorisation
                        </label>
                        <p>
                          Upload an agency authorisation letter or written
                          mandate from the property owner confirming that you
                          are authorised to represent or market properties.
                        </p>
                        <input
                          id="authorisationFile"
                          type="file"
                          accept=".jpg,.jpeg,.png,.pdf"
                          onChange={(e) =>
                            setAuthorisationFile(e.target.files?.[0] || null)
                          }
                          required
                        />
                        {authorisationFile && (
                          <p className="verification-file-name">
                            Selected: {authorisationFile.name}
                          </p>
                        )}
                      </div>
                    )}

                    <button type="submit" disabled={submitting}>
                      {submitting
                        ? "Submitting..."
                        : "Submit for verification"}
                    </button>
                  </form>

                  <p className="verification-privacy">
                    Your documents are stored privately and can only be
                    accessed by you and authorised TRP administrators.
                  </p>
                </div>
              )}

              {verification?.status === "approved" && (
                <div className="verification-approved">
                  <h3>You're ready to list properties.</h3>
                  <p>Your identity verification has been approved.</p>
                  <Link href="/my-properties">Go to my properties</Link>
                </div>
              )}
            </>
          )}
        </section>
      </main>

      <Footer />
    </>
  );
}
