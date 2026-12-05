// Web app URL of the Google Apps Script that writes to the sheet.
const SIGNUP_URL =
  "https://script.google.com/macros/s/AKfycbzSdSE6JsneV7UFWUvXF7t_Tl3yBChipS8aGabCu1Qe_Xq_ElufHk6WoMU8SoR_7k2w/exec";

const form = document.getElementById("signup");
const status = document.querySelector(".signup-status");

function trackLaunchSignup() {
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: "generate_lead",
    form_name: "launch_waitlist",
  });
}

if (form) {
  const { email, consent, website } = form.elements;
  const button = form.querySelector('button[type="submit"]');
  // The messages shown to visitors live in index.html (data-* attributes on .signup-status).
  const message = (key) => (status.textContent = status.dataset[key]);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (website.value) return; // honeypot: only bots fill this in

    const address = email.value.trim();
    if (!address || !email.validity.valid) {
      message("invalidEmail");
      email.focus();
      return;
    }
    if (!consent.checked) {
      message("needConsent");
      consent.focus();
      return;
    }

    button.disabled = true;
    message("sending");

    const body = new URLSearchParams({
      email: address,
      source: location.href,
    });

    try {
      // "no-cors": Google's script sends no CORS headers, so the answer cannot be read here.
      // The request still arrives. Only a network failure ends up in the catch.
      await fetch(SIGNUP_URL, { method: "POST", mode: "no-cors", body });

      trackLaunchSignup();

      form.hidden = true;
      message("success");
    } catch (error) {
      console.error("Sign-up failed:", error);
      message("error");
      button.disabled = false;
    }
  });
}
