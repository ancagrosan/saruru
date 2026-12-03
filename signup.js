const SIGNUP_URL =
  "https://script.google.com/macros/s/AKfycbzSdSE6JsneV7UFWUvXF7t_Tl3yBChipS8aGabCu1Qe_Xq_ElufHk6WoMU8SoR_7k2w/exec";

const form = document.getElementById("signup");

if (form) {
  const email = form.elements.email;
  const consent = form.elements.consent;
  const website = form.elements.website;
  const button = form.querySelector('button[type="submit"]');
  const status = document.querySelector(".signup-status");

  const say = (message) => {
    status.textContent = message;
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const address = email.value.trim();

    if (!address || !email.validity.valid) {
      say("Introdu o adresă de email validă.");
      email.focus();
      return;
    }

    if (!consent.checked) {
      say("Trebuie să accepți termenii.");
      consent.focus();
      return;
    }

    // Honeypot: avoid bots
    if (website.value) {
      return;
    }

    button.disabled = true;
    say("Se trimite...");

    const body = new URLSearchParams({
      email: address,
      source: window.location.href,
      website: website.value,
    });

    try {
      await fetch(SIGNUP_URL, {
        method: "POST",
        mode: "no-cors",
        body,
      });

      form.hidden = true;
      say("Mulțumim! Te anunțăm prin email când Sarūrū este disponibil.");
    } catch (error) {
      console.error("Signup error:", error);
      say("Nu am reușit să salvăm. Încearcă din nou.");
      button.disabled = false;
    }
  });
}
