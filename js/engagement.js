// Assignment 3 features: recommendations, reviews, live chat and consent-based analytics.
// These IDs are public by design. Never put passwords, API secrets or private keys in this file.
const GA_MEASUREMENT_ID = "G-B44EKRZK0V";
const TIDIO_SCRIPT_URL = "https://code.tidio.co/3x6rz8gfy1zcprjfsaaakxxwfxsd810l.js";

const CONSENT_KEY = "novatech_analytics_consent";
const TRACKED_ORDER_KEY = "novatech_tracked_order";
const REVIEWS_API = "https://api.github.com/repos/mhasan142200-ai/novatech-commerce-experience/issues?labels=approved-review&state=all&per_page=50";

const starterPicks = [6, 4, 5];
const relatedProducts = {
    1: [4, 2, 3],
    2: [3, 1, 4],
    3: [2, 6, 5],
    4: [1, 3, 2],
    5: [3, 6, 1],
    6: [3, 2, 1]
};

/* Recommendations */
function getRecommendations(cart, limit = 3) {
    if (cart.length === 0) return starterPicks.slice(0, limit).map(id => ({ id, reason: "" }));

    const inCart = new Set(cart.map(item => item.id));
    const scores = new Map();

    cart.forEach(item => {
        (relatedProducts[item.id] || []).forEach((id, index, list) => {
            if (inCart.has(id)) return;
            const points = list.length - index;
            const current = scores.get(id) || { score: 0, best: 0, reason: "" };
            current.score += points;
            if (points > current.best) {
                current.best = points;
                current.reason = products.find(product => product.id === item.id).name;
            }
            scores.set(id, current);
        });
    });

    return [...scores.entries()]
        .sort((a, b) => b[1].score - a[1].score || a[0] - b[0])
        .slice(0, limit)
        .map(([id, { reason }]) => ({ id, reason }));
}

function renderRecommendations() {
    const section = document.getElementById("recommendations");
    if (!section) return;

    const cart = getCart();
    const picks = getRecommendations(cart);
    section.hidden = picks.length === 0;
    document.getElementById("recommendations-title").textContent = cart.length ? "Recommended for You" : "Good Places to Start";
    document.getElementById("recommendations-note").textContent = cart.length
        ? "Picked to go with the items in your cart. Your cart stays in this browser."
        : "A few useful starting points. Add an item to see matching suggestions.";
    document.getElementById("recommendations-grid").innerHTML = picks.map(({ id, reason }) => {
        const card = createProductCard(products.find(product => product.id === id));
        return `<div class="recommendation">${reason ? `<p class="recommendation-reason">Goes with ${reason}</p>` : ""}${card}</div>`;
    }).join("");
}

/* Reviews: public GitHub issues that the store owner has approved */
function readIssueField(body, heading) {
    const sections = String(body || "").replace(/\r/g, "").split(/^### /m);
    const match = sections.find(section => section.split("\n")[0].trim() === heading);
    return match ? match.split("\n").slice(1).join("\n").trim() : "";
}

function parseReview(issue) {
    if (issue.pull_request) return null;

    const product = products.find(item => item.name === readIssueField(issue.body, "Product"));
    const rating = Number(readIssueField(issue.body, "Rating").match(/^[1-5]/)?.[0]);
    const text = readIssueField(issue.body, "Review");
    if (!product || !rating || !text) return null;

    return {
        product: product.name,
        rating,
        text: text.slice(0, 800),
        connection: readIssueField(issue.body, "Your connection to NovaTech") || "Connection not stated",
        author: issue.user?.login || "GitHub user",
        date: issue.created_at
    };
}

// Review content comes from the public, so it is only ever added as text, never as HTML.
function createReviewCard(review) {
    const card = document.createElement("article");
    card.className = "review-card";

    const addText = (tag, className, text) => {
        const element = document.createElement(tag);
        element.className = className;
        element.textContent = text;
        card.appendChild(element);
        return element;
    };

    const stars = addText("p", "review-stars", "★".repeat(review.rating) + "☆".repeat(5 - review.rating));
    stars.setAttribute("role", "img");
    stars.setAttribute("aria-label", `${review.rating} out of 5 stars`);
    addText("h3", "review-product", review.product);
    addText("p", "review-text", review.text);
    const date = new Date(review.date).toLocaleDateString("en-CA", { dateStyle: "medium" });
    addText("p", "review-meta", `@${review.author} · ${date}`);
    addText("p", "review-connection", review.connection);
    return card;
}

async function loadReviews() {
    const list = document.getElementById("reviews-list");
    const status = document.getElementById("reviews-status");
    if (!list || !status) return;

    try {
        const response = await fetch(REVIEWS_API, { headers: { Accept: "application/vnd.github+json" } });
        if (!response.ok) throw new Error(`GitHub returned ${response.status}`);

        const reviews = (await response.json()).map(parseReview).filter(Boolean);
        list.replaceChildren(...reviews.map(createReviewCard));
        if (reviews.length === 0) {
            status.textContent = "No approved reviews yet. Be the first to share honest feedback.";
            return;
        }

        const average = reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length;
        status.textContent = `${average.toFixed(1)} out of 5 from ${reviews.length} ${reviews.length === 1 ? "review" : "reviews"}`;
    } catch {
        status.textContent = "Reviews could not load right now. Please refresh the page in a few minutes.";
    }
}

/* Live chat: the provider loads only after the visitor chooses to chat */
function setupChat() {
    if (!/^https:\/\/code\.tidio\.co\/[a-z0-9]+\.js$/i.test(TIDIO_SCRIPT_URL)) return;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "chat-launcher";
    button.textContent = "Chat with us";
    button.title = "Opens Tidio live chat, which may use cookies";
    document.body.appendChild(button);

    button.addEventListener("click", () => {
        button.disabled = true;
        button.textContent = "Opening chat…";
        document.addEventListener("tidioChat-ready", () => {
            button.remove();
            window.tidioChatApi.open();
        }, { once: true });

        const script = document.createElement("script");
        script.src = TIDIO_SCRIPT_URL;
        script.async = true;
        script.onerror = () => {
            script.remove();
            button.disabled = false;
            button.textContent = "Chat with us";
            showToast("Chat could not load. Please try again.");
        };
        document.body.appendChild(script);
    });
}

/* Analytics: Google Analytics 4 loads only after the visitor accepts */
function getConsent() {
    try {
        return localStorage.getItem(CONSENT_KEY);
    } catch {
        return null;
    }
}

function trackEvent(name, parameters = {}) {
    if (typeof window.gtag === "function") window.gtag("event", name, parameters);
}

function toAnalyticsItem({ id, name, price, quantity = 1 }) {
    return { item_id: `NT-${id}`, item_name: name, price, quantity };
}

function trackPageCommerce() {
    if (document.getElementById("checkout-items")) {
        const cart = getDetailedCart();
        if (cart.length) {
            trackEvent("begin_checkout", {
                currency: "CAD",
                value: calculateTotals(cart).subtotal / 100,
                items: cart.map(toAnalyticsItem)
            });
        }
    }

    if (!document.getElementById("order-confirmation")) return;
    try {
        const order = JSON.parse(sessionStorage.getItem(ORDER_KEY));
        if (order?.status !== "COMPLETED" || sessionStorage.getItem(TRACKED_ORDER_KEY) === order.orderId) return;

        trackEvent("purchase", {
            transaction_id: order.orderId,
            currency: "CAD",
            value: order.totals.subtotal / 100,
            tax: order.totals.tax / 100,
            shipping: order.totals.shipping / 100,
            items: order.items.map(toAnalyticsItem)
        });
        sessionStorage.setItem(TRACKED_ORDER_KEY, order.orderId);
    } catch {
        // The order confirmation still works when storage is unavailable.
    }
}

function loadAnalytics() {
    if (typeof window.gtag === "function") return;

    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
        window.dataLayer.push(arguments);
    };
    window.gtag("consent", "default", {
        analytics_storage: "granted",
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied"
    });
    window.gtag("js", new Date());
    window.gtag("config", GA_MEASUREMENT_ID, {
        allow_google_signals: false,
        allow_ad_personalization_signals: false
    });

    const script = document.createElement("script");
    script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`;
    script.async = true;
    document.head.appendChild(script);
    trackPageCommerce();
}

function clearAnalyticsCookies() {
    document.cookie.split(";")
        .map(cookie => cookie.split("=")[0].trim())
        .filter(name => name === "_ga" || name.startsWith("_ga_"))
        .forEach(name => {
            document.cookie = `${name}=; Max-Age=0; path=/`;
            document.cookie = `${name}=; Max-Age=0; path=/; domain=${window.location.hostname}`;
        });
}

function showConsentBanner() {
    if (document.querySelector(".consent-banner")) return;

    const banner = document.createElement("section");
    banner.className = "consent-banner";
    banner.setAttribute("aria-label", "Analytics choice");
    banner.innerHTML = `
        <p>May we use Google Analytics to see how the site is used? It is optional and off until you accept. <a href="privacy.html#policy-4">Learn more</a></p>
        <div>
            <button type="button" class="btn btn-outline" data-consent="denied">Decline</button>
            <button type="button" class="btn" data-consent="granted">Accept</button>
        </div>
    `;
    document.body.appendChild(banner);

    banner.addEventListener("click", event => {
        const choice = event.target.closest("[data-consent]")?.dataset.consent;
        if (!choice) return;

        const wasTracking = typeof window.gtag === "function";
        try {
            localStorage.setItem(CONSENT_KEY, choice);
        } catch {
            showToast("Your choice applies to this page only.");
        }
        banner.remove();

        if (choice === "granted") {
            loadAnalytics();
        } else {
            window[`ga-disable-${GA_MEASUREMENT_ID}`] = true;
            clearAnalyticsCookies();
            if (wasTracking) window.location.reload();
        }
    });
}

function setupAnalytics() {
    if (!/^G-[A-Z0-9]+$/.test(GA_MEASUREMENT_ID)) return;

    const preferences = document.getElementById("analytics-preferences");
    if (preferences) {
        preferences.hidden = false;
        preferences.addEventListener("click", showConsentBanner);
    }

    const consent = getConsent();
    if (consent === "granted") loadAnalytics();
    else if (consent !== "denied") showConsentBanner();
}

document.addEventListener("DOMContentLoaded", () => {
    renderRecommendations();
    loadReviews();
    setupChat();
    setupAnalytics();

    document.addEventListener("novatech:cart-updated", renderRecommendations);
    document.addEventListener("novatech:item-added", event => {
        const product = products.find(item => item.id === event.detail);
        trackEvent("add_to_cart", { currency: "CAD", value: product.price, items: [toAnalyticsItem(product)] });
    });
});
