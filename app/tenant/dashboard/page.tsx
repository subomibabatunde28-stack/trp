
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";
import { supabase } from "@/lib/supabase";

type Enquiry = {
  id: string;
  property_id: string;
  tenant_id: string;
  recipient_id: string;
  subject: string | null;
  initial_message: string;
  status: string;
  created_at: string;
  propertyTitle: string;
  propertyLocation: string;
};

type EnquiryMessage = {
  id: string;
  enquiry_id: string;
  sender_id: string;
  message: string;
  created_at: string;
};

export default function TenantDashboard() {
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [loading, setLoading] = useState(true);

  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [selectedEnquiry, setSelectedEnquiry] = useState<Enquiry | null>(null);
  const [messages, setMessages] = useState<EnquiryMessage[]>([]);
  const [reply, setReply] = useState("");

  const [loadingEnquiries, setLoadingEnquiries] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);

  const [inboxError, setInboxError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const loadEnquiries = useCallback(async (userId: string) => {
    setLoadingEnquiries(true);
    setInboxError("");

    const { data, error } = await supabase
      .from("property_enquiries")
      .select("*")
      .eq("tenant_id", userId)
      .order("created_at", { ascending: false });

    if (error) {
      setInboxError(error.message);
      setLoadingEnquiries(false);
      return;
    }

    const rows = data || [];

    if (rows.length === 0) {
      setEnquiries([]);
      setSelectedEnquiry(null);
      setMessages([]);
      setLoadingEnquiries(false);
      return;
    }

    const propertyIds = [...new Set(rows.map((item) => item.property_id))];

    const { data: properties, error: propertyError } = await supabase
      .from("properties")
      .select("id, title, city, state")
      .in("id", propertyIds);

    if (propertyError) {
      setInboxError(propertyError.message);
      setLoadingEnquiries(false);
      return;
    }

    const propertyMap = new Map(
      (properties || []).map((property) => [
        property.id,
        {
          title: property.title,
          location: [property.city, property.state].filter(Boolean).join(", "),
        },
      ])
    );

    const formatted: Enquiry[] = rows.map((item) => {
      const property = propertyMap.get(item.property_id);

      return {
        ...item,
        propertyTitle: property?.title || "Rental property",
        propertyLocation: property?.location || "Location unavailable",
      };
    });

    setEnquiries(formatted);

    setSelectedEnquiry((current) => {
      if (!current) return null;
      return formatted.find((item) => item.id === current.id) || null;
    });

    setLoadingEnquiries(false);
  }, []);

  useEffect(() => {
    async function loadTenant() {
      try {
        const {
          data: { user },
          error,
        } = await supabase.auth.getUser();

        if (error || !user) {
          router.replace("/login");
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from("profiles")
          .select("full_name, account_type")
          .eq("id", user.id)
          .single();

        if (profileError || profile?.account_type !== "tenant") {
          await supabase.auth.signOut();
          router.replace("/login");
          return;
        }

        setFullName(profile.full_name || "Tenant");
        setTenantId(user.id);

        await loadEnquiries(user.id);
      } catch {
        setInboxError("Unable to load your dashboard. Please try again.");
      } finally {
        setLoading(false);
      }
    }

    loadTenant();
  }, [router, loadEnquiries]);

  async function openEnquiry(enquiry: Enquiry) {
    setSelectedEnquiry(enquiry);
    setMessages([]);
    setReply("");
    setInboxError("");
    setSuccessMessage("");
    setLoadingMessages(true);

    const { data, error } = await supabase
      .from("property_enquiry_messages")
      .select("*")
      .eq("enquiry_id", enquiry.id)
      .order("created_at", { ascending: true });

    if (error) {
      setInboxError(error.message);
    } else {
      setMessages(data || []);
    }

    setLoadingMessages(false);
  }

  async function sendReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!tenantId || !selectedEnquiry || !reply.trim()) return;

    setSendingReply(true);
    setInboxError("");
    setSuccessMessage("");

    const { data, error } = await supabase
      .from("property_enquiry_messages")
      .insert({
        enquiry_id: selectedEnquiry.id,
        sender_id: tenantId,
        message: reply.trim(),
      })
      .select()
      .single();

    if (error) {
      setInboxError(error.message);
      setSendingReply(false);
      return;
    }

    setMessages((current) => [...current, data as EnquiryMessage]);
    setReply("");
    setSuccessMessage("Your message has been sent.");
    setSendingReply(false);
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  return (
    <>
      <Navbar />

      <main className="tenant-dashboard">
        <div className="tenant-dashboard-container">
          {loading ? (
            <div className="tenant-loading">
              Loading your dashboard...
            </div>
          ) : (
            <>
              <section className="tenant-welcome">
                <div>
                  <span className="tenant-eyebrow">TENANT DASHBOARD</span>
                  <h1>Welcome back, {fullName}.</h1>
                  <p>
                    Your next home starts with the right information.
                    Explore properties and manage your rental journey with TRP.
                  </p>
                </div>

                <button
                  type="button"
                  className="tenant-logout"
                  onClick={handleLogout}
                >
                  Sign out
                </button>
              </section>

              <section className="tenant-dashboard-grid">
                <Link
                  href="/properties"
                  className="tenant-dashboard-card tenant-primary-card"
                >
                  <span className="tenant-card-number">01</span>
                  <h2>Browse properties</h2>
                  <p>
                    Explore available rental properties across Nigeria.
                  </p>
                  <span className="tenant-card-link">
                    Explore properties →
                  </span>
                </Link>

                <div className="tenant-dashboard-card">
                  <span className="tenant-card-number">02</span>
                  <h2>My enquiries</h2>
                  <p>
                    View your property enquiries and continue conversations
                    with landlords and agents.
                  </p>
                  <span className="tenant-card-status">
                    {enquiries.length} {enquiries.length === 1 ? "enquiry" : "enquiries"}
                  </span>
                </div>

                <div className="tenant-dashboard-card">
                  <span className="tenant-card-number">03</span>
                  <h2>Saved properties</h2>
                  <p>
                    Keep track of properties you are interested in.
                  </p>
                  <span className="tenant-card-status">Coming next</span>
                </div>
              </section>

              <section className="landlord-inbox tenant-inbox">
                <div className="landlord-inbox-header">
                  <div>
                    <p className="tenant-eyebrow">YOUR COMMUNICATIONS</p>
                    <h2>My property enquiries</h2>
                    <p>
                      Read replies and continue conversations with property
                      owners and agents.
                    </p>
                  </div>

                  <button
                    type="button"
                    className="landlord-inbox-refresh"
                    disabled={loadingEnquiries}
                    onClick={() => loadEnquiries(tenantId)}
                  >
                    {loadingEnquiries ? "Refreshing..." : "Refresh"}
                  </button>
                </div>

                {inboxError && (
                  <p className="landlord-inbox-error">{inboxError}</p>
                )}

                <div className="landlord-inbox-layout">
                  <div className="landlord-enquiry-list">
                    {loadingEnquiries && enquiries.length === 0 ? (
                      <div className="landlord-inbox-empty">
                        <p>Loading your enquiries...</p>
                      </div>
                    ) : enquiries.length === 0 ? (
                      <div className="landlord-inbox-empty">
                        <h3>No enquiries yet</h3>
                        <p>
                          When you contact a landlord or agent about a
                          property, your conversation will appear here.
                        </p>
                        <Link href="/properties">
                          Browse properties →
                        </Link>
                      </div>
                    ) : (
                      enquiries.map((enquiry) => (
                        <button
                          type="button"
                          key={enquiry.id}
                          className={`landlord-enquiry-item ${
                            selectedEnquiry?.id === enquiry.id ? "active" : ""
                          }`}
                          onClick={() => openEnquiry(enquiry)}
                        >
                          <div className="landlord-enquiry-top">
                            <strong>
                              {enquiry.subject || "Property enquiry"}
                            </strong>
                            <span
                              className={`landlord-enquiry-status ${enquiry.status}`}
                            >
                              {enquiry.status}
                            </span>
                          </div>

                          <p>{enquiry.propertyTitle}</p>
                          <small>{enquiry.propertyLocation}</small>
                          <small>
                            {new Date(enquiry.created_at).toLocaleDateString()}
                          </small>
                        </button>
                      ))
                    )}
                  </div>

                  <div className="landlord-conversation">
                    {!selectedEnquiry ? (
                      <div className="landlord-inbox-empty">
                        <h3>Select an enquiry</h3>
                        <p>
                          Select one of your property enquiries to read
                          messages and reply.
                        </p>
                      </div>
                    ) : (
                      <>
                        <div className="landlord-conversation-header">
                          <h3>
                            {selectedEnquiry.subject || "Property enquiry"}
                          </h3>
                          <p>{selectedEnquiry.propertyTitle}</p>
                          <small>{selectedEnquiry.propertyLocation}</small>
                        </div>

                        <div className="landlord-message-list">
                          {loadingMessages ? (
                            <p>Loading conversation...</p>
                          ) : messages.length === 0 ? (
                            <p>No messages in this conversation yet.</p>
                          ) : (
                            messages.map((message) => (
                              <div
                                key={message.id}
                                className={`landlord-message ${
                                  message.sender_id === tenantId
                                    ? "sent"
                                    : "received"
                                }`}
                              >
                                <span>
                                  {message.sender_id === tenantId
                                    ? "You"
                                    : "Landlord / Agent"}
                                </span>
                                <p>{message.message}</p>
                                <small>
                                  {new Date(message.created_at).toLocaleString()}
                                </small>
                              </div>
                            ))
                          )}
                        </div>

                        <form
                          className="landlord-reply-form"
                          onSubmit={sendReply}
                        >
                          <textarea
                            value={reply}
                            onChange={(event) => setReply(event.target.value)}
                            placeholder="Write your message..."
                            rows={3}
                            required
                          />

                          <button
                            type="submit"
                            disabled={sendingReply || !reply.trim()}
                          >
                            {sendingReply ? "Sending..." : "Send message"}
                          </button>
                        </form>

                        {successMessage && (
                          <p className="landlord-inbox-success">
                            {successMessage}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </section>

              <section className="tenant-dashboard-note">
                <h2>Rent with more confidence.</h2>
                <p>
                  Take time to review property details and ask questions
                  before making rental decisions.
                </p>
                <Link href="/properties">Find a property →</Link>
              </section>
            </>
          )}
        </div>
      </main>

      <Footer />
    </>
  );
}
