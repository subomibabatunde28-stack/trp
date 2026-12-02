
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";
import { supabase } from "@/lib/supabase";

type TicketStatus =
  | "open"
  | "in_progress"
  | "awaiting_confirmation"
  | "resolved"
  | "closed";

type Ticket = {
  id: string;
  subject: string;
  category: string;
  description: string;
  status: TicketStatus;
  created_at: string;
  archived_at: string | null;
};

type Message = {
  id: string;
  sender_id: string;
  message: string;
  created_at: string;
};

const categories = [
  "General enquiry",
  "Account assistance",
  "Property complaint",
  "Report suspicious listing",
  "Report suspected scam",
  "Payment issue",
  "Technical problem",
  "Other",
];

function formatDate(date: string) {
  return new Date(date).toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function StatusBadge({ status }: { status: TicketStatus }) {
  const labels: Record<TicketStatus, string> = {
    open: "Open",
    in_progress: "In progress",
    awaiting_confirmation: "Awaiting your confirmation",
    resolved: "Resolved",
    closed: "Closed",
  };

  return (
    <span className={`support-status support-status-${status}`}>
      {labels[status]}
    </span>
  );
}

export default function SupportPage() {
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);

  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState(categories[0]);
  const [description, setDescription] = useState("");
  const [reply, setReply] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [processingAction, setProcessingAction] = useState(false);

  const [view, setView] = useState<"active" | "archived">("active");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadTickets = useCallback(async (id: string) => {
    const { data, error } = await supabase
      .from("support_tickets")
      .select("*")
      .eq("user_id", id)
      .order("created_at", { ascending: false });

    if (error) {
      setError(error.message);
      return;
    }

    const loaded = (data || []) as Ticket[];
    setTickets(loaded);

    setSelectedTicket((current) => {
      if (!current) return null;
      return loaded.find((ticket) => ticket.id === current.id) || null;
    });
  }, []);

  const loadMessages = useCallback(async (ticket: Ticket) => {
    setLoadingMessages(true);

    const { data, error } = await supabase
      .from("support_ticket_messages")
      .select("*")
      .eq("ticket_id", ticket.id)
      .order("created_at", { ascending: true });

    if (error) {
      setError(error.message);
      setLoadingMessages(false);
      return;
    }

    setMessages((data || []) as Message[]);
    setLoadingMessages(false);
  }, []);

  useEffect(() => {
    async function initialise() {
      const { data, error } = await supabase.auth.getUser();

      if (error || !data.user) {
        setLoading(false);
        return;
      }

      setUserId(data.user.id);
      await loadTickets(data.user.id);
      setLoading(false);
    }

    initialise();
  }, [loadTickets]);

  async function refreshTickets() {
    if (!userId) return;
    setError("");
    await loadTickets(userId);
  }

  async function createTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!userId) return;

    setSubmitting(true);
    setError("");
    setSuccess("");

    const { data, error } = await supabase
      .from("support_tickets")
      .insert({
        user_id: userId,
        subject: subject.trim(),
        category,
        description: description.trim(),
      })
      .select()
      .single();

    if (error || !data) {
      setError(error?.message || "Unable to submit your request.");
      setSubmitting(false);
      return;
    }

    const newTicket = data as Ticket;

    setView("active");
    setSelectedTicket(newTicket);
    setMessages([]);
    await loadTickets(userId);

    setSelectedTicket(newTicket);
    setSubject("");
    setCategory(categories[0]);
    setDescription("");
    setSuccess("Your support request has been submitted successfully.");
    setSubmitting(false);
  }

  async function sendReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!userId || !selectedTicket || !reply.trim()) return;

    if (
      selectedTicket.archived_at ||
      !["open", "in_progress"].includes(selectedTicket.status)
    ) {
      setError("This conversation is not currently accepting replies.");
      return;
    }

    setSubmitting(true);
    setError("");
    setSuccess("");

    const { error } = await supabase
      .from("support_ticket_messages")
      .insert({
        ticket_id: selectedTicket.id,
        sender_id: userId,
        message: reply.trim(),
      });

    if (error) {
      setError(error.message);
      setSubmitting(false);
      return;
    }

    setReply("");
    await loadMessages(selectedTicket);
    setSuccess("Your message has been sent.");
    setSubmitting(false);
  }

  async function selectTicket(ticket: Ticket) {
    setSelectedTicket(ticket);
    setMessages([]);
    setError("");
    setSuccess("");
    await loadMessages(ticket);
  }

  async function confirmResolution(resolved: boolean) {
    if (!selectedTicket) return;

    setProcessingAction(true);
    setError("");
    setSuccess("");

    const { error } = await supabase.rpc(
      "tenant_confirm_support_resolution",
      {
        p_ticket_id: selectedTicket.id,
        p_resolved: resolved,
      }
    );

    if (error) {
      setError(error.message);
      setProcessingAction(false);
      return;
    }

    await loadTickets(userId);
    setSelectedTicket((current) =>
      current
        ? {
            ...current,
            status: resolved ? "resolved" : "in_progress",
          }
        : null
    );

    setSuccess(
      resolved
        ? "Thank you for confirming. This request is now marked as resolved."
        : "Your request has been reopened. Our team can continue assisting you."
    );

    setProcessingAction(false);
  }

  async function archiveTicket() {
    if (!selectedTicket) return;

    setProcessingAction(true);
    setError("");
    setSuccess("");

    const { error } = await supabase.rpc(
      "tenant_archive_support_ticket",
      { p_ticket_id: selectedTicket.id }
    );

    if (error) {
      setError(error.message);
      setProcessingAction(false);
      return;
    }

    setSelectedTicket(null);
    setMessages([]);
    await loadTickets(userId);
    setView("archived");
    setSuccess("Conversation archived. Its history has been preserved.");
    setProcessingAction(false);
  }

  async function restoreTicket(ticket: Ticket) {
    setProcessingAction(true);
    setError("");
    setSuccess("");

    const { error } = await supabase.rpc(
      "tenant_restore_support_ticket",
      { p_ticket_id: ticket.id }
    );

    if (error) {
      setError(error.message);
      setProcessingAction(false);
      return;
    }

    await loadTickets(userId);
    setView("active");
    setSelectedTicket({
      ...ticket,
      archived_at: null,
    });
    await loadMessages({ ...ticket, archived_at: null });
    setSuccess("Your conversation has been restored.");
    setProcessingAction(false);
  }

  const activeTickets = tickets.filter(
    (ticket) => !ticket.archived_at
  );

  const archivedTickets = tickets.filter(
    (ticket) => Boolean(ticket.archived_at)
  );

  const activeCount = activeTickets.filter(
    (ticket) =>
      ticket.status === "open" ||
      ticket.status === "in_progress" ||
      ticket.status === "awaiting_confirmation"
  ).length;

  const visibleTickets =
    view === "archived" ? archivedTickets : activeTickets;

  const visibleMessages = messages.filter(
    (message) =>
      !(
        message.sender_id === userId &&
        message.message.trim() === selectedTicket?.description.trim()
      )
  );

  const canArchive =
    selectedTicket &&
    !selectedTicket.archived_at &&
    ["resolved", "closed"].includes(selectedTicket.status);

  return (
    <>
      <Navbar />

      <main className="support-page">
        <section className="support-hero">
          <div className="support-container support-hero-inner">
            <div className="support-eyebrow">TRP CUSTOMER CARE</div>

            <div className="support-hero-content">
              <div className="support-hero-copy">
                <h1>
                  We're here to <em>help.</em>
                </h1>
                <p>
                  Questions, concerns or something that doesn't feel right?
                  Talk to our team. We're here to make your rental experience
                  clearer and safer.
                </p>
              </div>

              <a href="#contact-support" className="support-hero-link">
                Contact support <span aria-hidden="true">↗</span>
              </a>
            </div>

            <div className="support-hero-bottom">
              <span>TRUSTED RENTAL PROPERTY</span>
              <span>Support that puts people first</span>
            </div>
          </div>
        </section>

        <div className="support-container support-content">
          <div className="support-intro">
            <div>
              <span className="support-section-label">HELP CENTRE</span>
              <h2>How can we assist you?</h2>
              <p>
                Send us a request and keep track of your conversation with
                the TRP support team.
              </p>
            </div>

            <Link href="/" className="support-back-link">
              ← Back to homepage
            </Link>
          </div>

          <div className="support-help-topics">
            <div className="support-topic">
              <span className="support-topic-number">01</span>
              <div>
                <h3>Account assistance</h3>
                <p>Help with your account, profile or using TRP.</p>
              </div>
            </div>

            <div className="support-topic">
              <span className="support-topic-number">02</span>
              <div>
                <h3>Property concerns</h3>
                <p>Questions about listings, landlords or agents.</p>
              </div>
            </div>

            <div className="support-topic">
              <span className="support-topic-number">03</span>
              <div>
                <h3>Safety reports</h3>
                <p>Report suspicious listings or suspected scams.</p>
              </div>
            </div>
          </div>

          {!userId && !loading && (
            <div className="support-login-notice">
              <div>
                <h3>Sign in to access customer support</h3>
                <p>
                  Your TRP account allows you to submit requests and follow
                  responses from our team.
                </p>
              </div>
              <Link href="/login" className="support-primary-button">
                Log in to TRP →
              </Link>
            </div>
          )}

          {error && (
            <div role="alert" className="support-alert support-alert-error">
              {error}
            </div>
          )}

          {success && (
            <div role="status" className="support-alert support-alert-success">
              {success}
            </div>
          )}

          <div className="support-workspace">
            <section id="contact-support" className="support-form-panel">
              <div className="support-panel-heading">
                <span className="support-section-label">GET IN TOUCH</span>
                <h2>Send a request</h2>
                <p>
                  Tell us what happened or what you need help with. Our team
                  will respond through your support conversation.
                </p>
              </div>

              <form onSubmit={createTicket} className="support-form">
                <div className="support-field">
                  <label htmlFor="support-subject">Subject</label>
                  <input
                    id="support-subject"
                    required
                    maxLength={120}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="What do you need help with?"
                  />
                </div>

                <div className="support-field">
                  <label htmlFor="support-category">Request category</label>
                  <select
                    id="support-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    {categories.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="support-field">
                  <div className="support-label-row">
                    <label htmlFor="support-description">Your message</label>
                    <span>{description.length}/3000</span>
                  </div>
                  <textarea
                    id="support-description"
                    required
                    minLength={10}
                    maxLength={3000}
                    rows={6}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Please explain how we can help..."
                  />
                </div>

                <p className="support-privacy-note">
                  For your safety, never include passwords, OTP codes or
                  sensitive banking information.
                </p>

                <button
                  type="submit"
                  disabled={!userId || submitting || loading}
                  className="support-primary-button support-submit-button"
                >
                  {submitting ? "Submitting..." : "Submit request"}
                  {!submitting && <span aria-hidden="true">→</span>}
                </button>

                {!userId && !loading && (
                  <p className="support-form-hint">
                    Log in before submitting a request.
                  </p>
                )}
              </form>
            </section>

            <section id="support-history" className="support-history-panel">
              <div className="support-history-heading">
                <div>
                  <span className="support-section-label">YOUR ACCOUNT</span>
                  <h2>Your conversations</h2>
                  <p>Keep track of your support requests and replies.</p>
                </div>

                {userId && (
                  <div className="support-ticket-count">
                    <strong>{tickets.length}</strong>
                    <span>Total requests</span>
                  </div>
                )}
              </div>

              {userId && (
                <div className="support-active-count">
                  <span className="support-active-dot" />
                  {activeCount} active{" "}
                  {activeCount === 1 ? "request" : "requests"}
                </div>
              )}

              <div className="support-archive-tabs">
                <button
                  type="button"
                  className={view === "active" ? "active" : ""}
                  onClick={() => {
                    setView("active");
                    setSelectedTicket(null);
                    setMessages([]);
                  }}
                >
                  Active & completed ({activeTickets.length})
                </button>
                <button
                  type="button"
                  className={view === "archived" ? "active" : ""}
                  onClick={() => {
                    setView("archived");
                    setSelectedTicket(null);
                    setMessages([]);
                  }}
                >
                  Archived ({archivedTickets.length})
                </button>
              </div>

              <div className="support-ticket-list">
                {loading ? (
                  <p className="support-empty-state">
                    Loading your requests...
                  </p>
                ) : !userId ? (
                  <p className="support-empty-state">
                    Sign in to view your support history and messages.
                  </p>
                ) : visibleTickets.length === 0 ? (
                  <div className="support-empty-state">
                    <h3>
                      {view === "archived"
                        ? "No archived conversations"
                        : "No requests yet"}
                    </h3>
                    <p>
                      {view === "archived"
                        ? "Conversations you archive will appear here. You can restore them at any time."
                        : "Your submitted requests will appear here, along with updates from our team."}
                    </p>
                  </div>
                ) : (
                  visibleTickets.map((ticket) => (
                    <button
                      key={ticket.id}
                      type="button"
                      onClick={() => selectTicket(ticket)}
                      className={`support-ticket-item ${
                        selectedTicket?.id === ticket.id
                          ? "support-ticket-selected"
                          : ""
                      }`}
                    >
                      <div className="support-ticket-item-top">
                        <h3>{ticket.subject}</h3>
                        <StatusBadge status={ticket.status} />
                      </div>
                      <p>
                        {ticket.category} <span>·</span>{" "}
                        {formatDate(ticket.created_at)}
                      </p>
                      <span className="support-ticket-action">
                        {selectedTicket?.id === ticket.id
                          ? "Currently viewing"
                          : "View conversation →"}
                      </span>
                    </button>
                  ))
                )}
              </div>

              {selectedTicket && (
                <div className="support-conversation">
                  <div className="support-conversation-heading">
                    <div>
                      <span className="support-section-label">
                        MESSAGE THREAD
                      </span>
                      <h3>{selectedTicket.subject}</h3>
                    </div>
                    <StatusBadge status={selectedTicket.status} />
                  </div>

                  <div className="support-message-list">
                    <div className="support-message support-message-user">
                      <span className="support-message-author">
                        Your original request
                      </span>
                      <p>{selectedTicket.description}</p>
                      <time>{formatDate(selectedTicket.created_at)}</time>
                    </div>

                    {loadingMessages ? (
                      <p className="support-empty-state">
                        Loading conversation...
                      </p>
                    ) : (
                      visibleMessages.map((message) => (
                        <div
                          key={message.id}
                          className={`support-message ${
                            message.sender_id === userId
                              ? "support-message-user"
                              : "support-message-team"
                          }`}
                        >
                          <span className="support-message-author">
                            {message.sender_id === userId
                              ? "You"
                              : "TRP Support"}
                          </span>
                          <p>{message.message}</p>
                          <time>{formatDate(message.created_at)}</time>
                        </div>
                      ))
                    )}

                    {!loadingMessages && visibleMessages.length === 0 && (
                      <p className="support-no-replies">
                        No replies yet. Our support team can respond here.
                      </p>
                    )}
                  </div>

                  {selectedTicket.status === "awaiting_confirmation" &&
                    !selectedTicket.archived_at && (
                      <div className="support-resolution-panel">
                        <h4>Has your issue been resolved?</h4>
                        <p>
                          Our support team believes this request has been
                          addressed. Please confirm whether you are satisfied.
                        </p>
                        <div className="support-resolution-actions">
                          <button
                            type="button"
                            className="support-primary-button"
                            disabled={processingAction}
                            onClick={() => confirmResolution(true)}
                          >
                            Yes, my issue is resolved
                          </button>
                          <button
                            type="button"
                            className="support-secondary-button"
                            disabled={processingAction}
                            onClick={() => confirmResolution(false)}
                          >
                            No, I still need help
                          </button>
                        </div>
                      </div>
                    )}

                  {!selectedTicket.archived_at &&
                  ["open", "in_progress"].includes(selectedTicket.status) ? (
                    <form onSubmit={sendReply} className="support-reply-form">
                      <label htmlFor="support-reply">Reply to support</label>
                      <textarea
                        id="support-reply"
                        rows={3}
                        required
                        maxLength={3000}
                        value={reply}
                        onChange={(e) => setReply(e.target.value)}
                        placeholder="Write your message..."
                      />
                      <button
                        type="submit"
                        disabled={submitting || !reply.trim()}
                        className="support-primary-button"
                      >
                        {submitting ? "Sending..." : "Send reply →"}
                      </button>
                    </form>
                  ) : selectedTicket.status === "awaiting_confirmation" ? (
                    <p className="support-closed-note">
                      Please use the confirmation buttons above to let our
                      team know whether you still need assistance.
                    </p>
                  ) : (
                    <p className="support-closed-note">
                      {selectedTicket.archived_at
                        ? "This conversation is archived. Its history is preserved."
                        : `This request is ${selectedTicket.status}.`}
                    </p>
                  )}

                  {canArchive && (
                    <div className="support-archive-action">
                      <p>
                        This request is complete. You can archive it to keep
                        your active conversation list organised. The history
                        will not be deleted.
                      </p>
                      <button
                        type="button"
                        className="support-secondary-button"
                        disabled={processingAction}
                        onClick={archiveTicket}
                      >
                        {processingAction
                          ? "Please wait..."
                          : "Archive conversation"}
                      </button>
                    </div>
                  )}

                  {selectedTicket.archived_at && (
                    <div className="support-archive-action">
                      <p>
                        This conversation is archived. You can restore it to
                        your active list whenever you need to refer to it.
                      </p>
                      <button
                        type="button"
                        className="support-primary-button"
                        disabled={processingAction}
                        onClick={() => restoreTicket(selectedTicket)}
                      >
                        {processingAction
                          ? "Restoring..."
                          : "Restore conversation"}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>

          <div className="support-safety-note">
            <div>
              <span className="support-section-label">STAY SAFE WITH TRP</span>
              <p>
                Independently confirm a property's details and the identity
                and authority of the person receiving payment before sending
                money. Report suspicious listings or suspected scams to TRP.
              </p>
            </div>
            <span className="support-safety-tag">
              Built around trust and transparency.
            </span>
          </div>
        </div>
      </main>

      <Footer />
    </>
  );
}
