
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";
import { supabase } from "@/lib/supabase";
import VerificationManagement from "@/components/verification-management";
import LiveLocationMonitor from "@/components/live-location-monitor";

type Property = {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  property_type: string;
  state: string;
  city: string;
  area: string;
  bedrooms: number;
  bathrooms: number;
  rent_amount: number;
  payment_period: string;
  additional_costs: number;
  status: "pending" | "approved" | "rejected";
  created_at: string;
};

type TicketStatus =
  | "open"
  | "in_progress"
  | "awaiting_confirmation"
  | "resolved"
  | "closed";

type Ticket = {
  id: string;
  user_id: string;
  subject: string;
  category: string;
  description: string;
  status: TicketStatus;
  created_at: string;
  archived_at: string | null;
};

type SupportMessage = {
  id: string;
  ticket_id: string;
  sender_id: string;
  message: string;
  created_at: string;
};

const statusLabels: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  awaiting_confirmation: "Awaiting confirmation",
  resolved: "Resolved",
  closed: "Closed",
};

export default function AdminDashboard() {
  const router = useRouter();

  const [properties, setProperties] = useState<Property[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [messages, setMessages] = useState<SupportMessage[]>([]);

  const [loading, setLoading] = useState(true);
  const [supportLoading, setSupportLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState("");
  const [updatingTicketId, setUpdatingTicketId] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [supportError, setSupportError] = useState("");
  const [supportNotice, setSupportNotice] = useState("");

  const [filter, setFilter] = useState("all");
  const [ticketFilter, setTicketFilter] = useState("all");
  const [selectedTicketId, setSelectedTicketId] = useState("");
  const [reply, setReply] = useState("");
  const [adminUserId, setAdminUserId] = useState("");

  const loadSupportTickets = useCallback(async () => {
    setSupportError("");

    const { data, error: ticketError } = await supabase
      .from("support_tickets")
      .select("*")
      .order("created_at", { ascending: false });

    if (ticketError) {
      setSupportError(ticketError.message);
      return;
    }

    const loadedTickets = (data || []) as Ticket[];
    setTickets(loadedTickets);

    if (
      loadedTickets.length > 0 &&
      !loadedTickets.some((ticket) => ticket.id === selectedTicketId)
    ) {
      setSelectedTicketId(loadedTickets[0].id);
    }

    if (loadedTickets.length === 0) {
      setSelectedTicketId("");
      setMessages([]);
    }
  }, [selectedTicketId]);

  const loadProperties = useCallback(async () => {
    setError("");

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      const user = authData.user;

      if (!user) {
        router.replace("/login");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("is_admin")
        .eq("id", user.id)
        .single();

      if (profileError) throw profileError;

      if (!profile?.is_admin) {
        router.replace("/dashboard");
        return;
      }

      setAdminUserId(user.id);

      const { data, error: propertyError } = await supabase
        .from("properties")
        .select("*")
        .order("created_at", { ascending: false });

      if (propertyError) throw propertyError;

      setProperties((data || []) as Property[]);
      await loadSupportTickets();
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load the admin dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, [router, loadSupportTickets]);

  useEffect(() => {
    loadProperties();
  }, [loadProperties]);

  async function openTicket(ticketId: string) {
    setSelectedTicketId(ticketId);
    setSupportLoading(true);
    setSupportError("");
    setSupportNotice("");
    setMessages([]);
    setReply("");

    const { data, error: messageError } = await supabase
      .from("support_ticket_messages")
      .select("*")
      .eq("ticket_id", ticketId)
      .order("created_at", { ascending: true });

    if (messageError) {
      setSupportError(messageError.message);
    } else {
      setMessages((data || []) as SupportMessage[]);
    }

    setSupportLoading(false);
  }

  async function sendReply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!reply.trim() || !selectedTicketId || !adminUserId) return;

    setSendingReply(true);
    setSupportError("");
    setSupportNotice("");

    try {
      const { error: insertError } = await supabase
        .from("support_ticket_messages")
        .insert({
          ticket_id: selectedTicketId,
          sender_id: adminUserId,
          message: reply.trim(),
        });

      if (insertError) throw insertError;

      setReply("");

      const { data, error: messageError } = await supabase
        .from("support_ticket_messages")
        .select("*")
        .eq("ticket_id", selectedTicketId)
        .order("created_at", { ascending: true });

      if (messageError) throw messageError;

      setMessages((data || []) as SupportMessage[]);
      setSupportNotice("Your reply has been sent.");
    } catch (err: unknown) {
      setSupportError(
        err instanceof Error ? err.message : "Unable to send your reply."
      );
    } finally {
      setSendingReply(false);
    }
  }

  async function updateTicketStatus(
    ticketId: string,
    newStatus: TicketStatus
  ) {
    setUpdatingTicketId(ticketId);
    setSupportError("");
    setSupportNotice("");

    try {
      const { error: updateError } = await supabase
        .from("support_tickets")
        .update({ status: newStatus })
        .eq("id", ticketId);

      if (updateError) throw updateError;

      setTickets((current) =>
        current.map((ticket) =>
          ticket.id === ticketId
            ? { ...ticket, status: newStatus }
            : ticket
        )
      );

      setSupportNotice(
        newStatus === "awaiting_confirmation"
          ? "The tenant can now confirm whether the issue has been resolved."
          : "Ticket status updated successfully."
      );
    } catch (err: unknown) {
      setSupportError(
        err instanceof Error
          ? err.message
          : "Unable to update ticket status."
      );
    } finally {
      setUpdatingTicketId("");
    }
  }

  async function updateStatus(
    propertyId: string,
    newStatus: "approved" | "rejected"
  ) {
    const action = newStatus === "approved" ? "approve" : "reject";

    if (!window.confirm(`Are you sure you want to ${action} this property?`)) {
      return;
    }

    setUpdatingId(propertyId);
    setError("");
    setNotice("");

    try {
      const { error: updateError } = await supabase
        .from("properties")
        .update({ status: newStatus })
        .eq("id", propertyId);

      if (updateError) throw updateError;

      setProperties((current) =>
        current.map((property) =>
          property.id === propertyId
            ? { ...property, status: newStatus }
            : property
        )
      );

      setNotice(
        newStatus === "approved"
          ? "Property approved successfully."
          : "Property rejected successfully."
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to update property status."
      );
    } finally {
      setUpdatingId("");
    }
  }

  async function handleLogout() {
    const { error: logoutError } = await supabase.auth.signOut();

    if (logoutError) {
      setError(logoutError.message);
      return;
    }

    router.replace("/login");
  }

  function formatPrice(amount: number) {
    return new Intl.NumberFormat("en-NG", {
      style: "currency",
      currency: "NGN",
      maximumFractionDigits: 0,
    }).format(Number(amount) || 0);
  }

  function formatDate(date: string) {
    return new Date(date).toLocaleString("en-NG", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  const pendingCount = properties.filter(
    (property) => property.status === "pending"
  ).length;

  const approvedCount = properties.filter(
    (property) => property.status === "approved"
  ).length;

  const rejectedCount = properties.filter(
    (property) => property.status === "rejected"
  ).length;

  const filteredProperties =
    filter === "all"
      ? properties
      : properties.filter((property) => property.status === filter);

  const filteredTickets =
    ticketFilter === "all"
      ? tickets
      : tickets.filter((ticket) => {
          if (ticketFilter === "archived") {
            return Boolean(ticket.archived_at);
          }

          if (ticketFilter === "active") {
            return (
              !ticket.archived_at &&
              ["open", "in_progress", "awaiting_confirmation"].includes(
                ticket.status
              )
            );
          }

          return ticket.status === ticketFilter;
        });

  const selectedTicket = tickets.find(
    (ticket) => ticket.id === selectedTicketId
  );

  const activeTickets = tickets.filter(
    (ticket) =>
      !ticket.archived_at &&
      ["open", "in_progress", "awaiting_confirmation"].includes(ticket.status)
  ).length;

  const archivedTickets = tickets.filter(
    (ticket) => Boolean(ticket.archived_at)
  ).length;

  return (
    <>
      <Navbar />

      <main className="admin-page">
        <div className="admin-container">
          <div className="admin-heading">
            <div>
              <span className="dashboard-eyebrow">
                TRP ADMINISTRATION
              </span>
              <h1>Admin dashboard</h1>
              <p>
                Manage property submissions and monitor verification.
              </p>
            </div>

            <button className="admin-logout" onClick={handleLogout}>
              Log out
            </button>
          </div>

          <div className="admin-stats">
            <div className="admin-stat-card">
              <span>Total submissions</span>
              <strong>{properties.length}</strong>
            </div>

            <div className="admin-stat-card">
              <span>Pending review</span>
              <strong>{pendingCount}</strong>
            </div>

            <div className="admin-stat-card">
              <span>Approved</span>
              <strong>{approvedCount}</strong>
            </div>

            <div className="admin-stat-card">
              <span>Rejected</span>
              <strong>{rejectedCount}</strong>
            </div>
          </div>

          {error && (
            <div className="admin-message admin-error">{error}</div>
          )}

          {notice && (
            <div className="admin-message admin-success">{notice}</div>
          )}
        <VerificationManagement />
        <LiveLocationMonitor />
          {/* SUPPORT INBOX */}
          <section className="admin-support-section">
            <div className="admin-support-heading">
              <div>
                <span className="dashboard-eyebrow">CUSTOMER CARE</span>
                <h2>Support inbox</h2>
                <p>
                  Read tenant enquiries, respond to requests and manage
                  support tickets.
                </p>
              </div>

              <button
                className="admin-refresh"
                onClick={loadSupportTickets}
              >
                Refresh inbox
              </button>
            </div>

            <div className="admin-support-stats">
              <div>
                <span>Total tickets</span>
                <strong>{tickets.length}</strong>
              </div>
              <div>
                <span>Active tickets</span>
                <strong>{activeTickets}</strong>
              </div>
              <div>
                <span>Resolved</span>
                <strong>
                  {tickets.filter((ticket) => ticket.status === "resolved").length}
                </strong>
              </div>
              <div>
                <span>Archived</span>
                <strong>{archivedTickets}</strong>
              </div>
            </div>

            {supportError && (
              <div className="admin-message admin-error">
                {supportError}
              </div>
            )}

            {supportNotice && (
              <div className="admin-message admin-success">
                {supportNotice}
              </div>
            )}

            <div className="admin-support-filters">
              {[
                "all",
                "active",
                "open",
                "in_progress",
                "awaiting_confirmation",
                "resolved",
                "closed",
                "archived",
              ].map((status) => (
                <button
                  key={status}
                  className={ticketFilter === status ? "active" : ""}
                  onClick={() => setTicketFilter(status)}
                >
                  {status === "all"
                    ? "All tickets"
                    : status === "active"
                      ? "Active"
                      : status === "archived"
                        ? "Archived"
                        : statusLabels[status as TicketStatus]}
                </button>
              ))}
            </div>

            <div className="admin-support-layout">
              <div className="admin-support-ticket-list">
                {filteredTickets.length === 0 ? (
                  <div className="admin-support-empty">
                    <h3>No support tickets</h3>
                    <p>
                      Tickets submitted by users will appear here.
                    </p>
                  </div>
                ) : (
                  filteredTickets.map((ticket) => (
                    <button
                      key={ticket.id}
                      className={`admin-support-ticket ${
                        selectedTicketId === ticket.id ? "selected" : ""
                      }`}
                      onClick={() => openTicket(ticket.id)}
                    >
                      <span className="admin-support-ticket-top">
                        <strong>{ticket.subject}</strong>
                        <span
                          className={`admin-support-status ${ticket.status}`}
                        >
                          {statusLabels[ticket.status]}
                        </span>
                      </span>

                      <span className="admin-support-category">
                        {ticket.category}
                      </span>

                      <span className="admin-support-date">
                        {formatDate(ticket.created_at)}
                      </span>

                      {ticket.archived_at && (
                        <span className="admin-support-date">
                          Archived by tenant
                        </span>
                      )}
                    </button>
                  ))
                )}
              </div>

              <div className="admin-support-conversation">
                {!selectedTicket ? (
                  <div className="admin-support-empty">
                    <h3>Select a support ticket</h3>
                    <p>
                      Choose a ticket from the list to read and respond.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="admin-support-conversation-header">
                      <div>
                        <span className="admin-support-category">
                          {selectedTicket.category}
                        </span>
                        <h3>{selectedTicket.subject}</h3>
                        <span className="admin-support-date">
                          Submitted {formatDate(selectedTicket.created_at)}
                        </span>
                        {selectedTicket.archived_at && (
                          <p className="admin-support-date">
                            Archived {formatDate(selectedTicket.archived_at)}
                          </p>
                        )}
                      </div>

                      <label className="admin-support-status-control">
                        <span>Ticket status</span>
                        <select
                          value={selectedTicket.status}
                          disabled={updatingTicketId === selectedTicket.id}
                          onChange={(event) =>
                            updateTicketStatus(
                              selectedTicket.id,
                              event.target.value as TicketStatus
                            )
                          }
                        >
                          <option value="open">Open</option>
                          <option value="in_progress">In progress</option>
                          <option value="awaiting_confirmation">
                            Awaiting tenant confirmation
                          </option>
                          <option value="resolved">Resolved</option>
                          <option value="closed">Closed</option>
                        </select>
                      </label>
                    </div>

                    {selectedTicket.archived_at && (
                      <div className="admin-support-closed">
                        This conversation has been archived by the tenant.
                        Its history remains available to administrators.
                      </div>
                    )}

                    <div className="admin-support-original-message">
                      <strong>Original request</strong>
                      <p>{selectedTicket.description}</p>
                    </div>

                    <div className="admin-support-messages">
                      <h4>Conversation</h4>

                      {supportLoading ? (
                        <p>Loading conversation...</p>
                      ) : messages.length === 0 ? (
                        <p className="admin-support-no-messages">
                          No replies yet. You can send the first response below.
                        </p>
                      ) : (
                        messages.map((message) => (
                          <div
                            key={message.id}
                            className={`admin-support-message ${
                              message.sender_id === adminUserId
                                ? "admin-reply"
                                : "customer-reply"
                            }`}
                          >
                            <span>
                              {message.sender_id === adminUserId
                                ? "TRP Support"
                                : "Customer"}
                            </span>
                            <p>{message.message}</p>
                            <small>{formatDate(message.created_at)}</small>
                          </div>
                        ))
                      )}
                    </div>

                    {selectedTicket.status === "closed" ? (
                      <div className="admin-support-closed">
                        This ticket is closed. Change its status to reopen
                        the conversation if further assistance is required.
                      </div>
                    ) : (
                      <form
                        className="admin-support-reply-form"
                        onSubmit={sendReply}
                      >
                        <label htmlFor="admin-support-reply">
                          Your response
                        </label>
                        <textarea
                          id="admin-support-reply"
                          value={reply}
                          onChange={(event) => setReply(event.target.value)}
                          placeholder="Write a helpful response to the customer..."
                          rows={4}
                          required
                        />
                        <button
                          type="submit"
                          disabled={sendingReply || !reply.trim()}
                        >
                          {sendingReply ? "Sending..." : "Send response"}
                        </button>
                      </form>
                    )}
                  </>
                )}
              </div>
            </div>
          </section>

          {/* PROPERTY MANAGEMENT */}
          <section className="admin-properties-section">
            <div className="admin-section-heading">
              <div>
                <h2>Property submissions</h2>
                <p>Review listings submitted by landlords and agents.</p>
              </div>

              <button
                className="admin-refresh"
                onClick={loadProperties}
                disabled={loading}
              >
                Refresh
              </button>
            </div>

            <div className="admin-filters">
              {["all", "pending", "approved", "rejected"].map((status) => (
                <button
                  key={status}
                  className={filter === status ? "active" : ""}
                  onClick={() => setFilter(status)}
                >
                  {status === "all"
                    ? "All properties"
                    : status.charAt(0).toUpperCase() + status.slice(1)}
                </button>
              ))}
            </div>

            {loading ? (
              <div className="admin-empty">
                Loading property submissions...
              </div>
            ) : filteredProperties.length === 0 ? (
              <div className="admin-empty">
                <h3>No properties found</h3>
                <p>
                  There are currently no properties in this category.
                </p>
              </div>
            ) : (
              <div className="admin-property-list">
                {filteredProperties.map((property) => (
                  <article
                    className="admin-property-card"
                    key={property.id}
                  >
                    <div className="admin-property-header">
                      <div>
                        <span className="admin-property-type">
                          {property.property_type}
                        </span>
                        <h3>{property.title}</h3>
                        <p>
                          {property.area}, {property.city}, {property.state}
                        </p>
                      </div>

                      <span
                        className={`my-property-status status-${property.status}`}
                      >
                        {property.status}
                      </span>
                    </div>

                    <p className="admin-property-description">
                      {property.description}
                    </p>

                    <div className="admin-property-details">
                      <span>{property.bedrooms} Bedrooms</span>
                      <span>{property.bathrooms} Bathrooms</span>
                      <span>{formatPrice(property.rent_amount)}</span>
                      <span>{property.payment_period}</span>
                    </div>

                    <div className="admin-property-actions">
                      {property.status !== "approved" && (
                        <button
                          className="admin-approve"
                          onClick={() =>
                            updateStatus(property.id, "approved")
                          }
                          disabled={updatingId === property.id}
                        >
                          {updatingId === property.id
                            ? "Updating..."
                            : "Approve property"}
                        </button>
                      )}

                      {property.status !== "rejected" && (
                        <button
                          className="admin-reject"
                          onClick={() =>
                            updateStatus(property.id, "rejected")
                          }
                          disabled={updatingId === property.id}
                        >
                          {updatingId === property.id
                            ? "Updating..."
                            : "Reject property"}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>

      <Footer />
    </>
  );
}
