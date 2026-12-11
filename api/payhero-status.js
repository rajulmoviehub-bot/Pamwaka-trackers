function getPayHeroAuthorization() {
  const username = process.env.PAYHERO_API_USERNAME;
  const password = process.env.PAYHERO_API_PASSWORD;
  const token = process.env.PAYHERO_API_KEY;

  if (username && password) {
    return "Basic " + Buffer.from(username + ":" + password).toString("base64");
  }
  if (token) return token.startsWith("Basic ") ? token : "Basic " + token;
  return null;
}

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const authorization = getPayHeroAuthorization();
  if (!authorization) {
    return res.status(503).json({ error: "Payment configuration is incomplete." });
  }

  const reference = String(req.query.reference || "").trim();
  if (!/^[A-Za-z0-9_-]{6,100}$/.test(reference)) {
    return res.status(400).json({ error: "A valid PayHero payment reference is required." });
  }

  try {
    const url = "https://backend.payhero.co.ke/api/v2/transaction-status?reference=" + encodeURIComponent(reference);
    const response = await fetch(url, {
      method: "GET",
      headers: { Authorization: authorization }
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return res.status(response.status === 404 ? 404 : 502).json({
        error: response.status === 404
          ? "Payment reference was not found."
          : "Unable to retrieve payment status from PayHero."
      });
    }

    const returnedReference = String(data.reference || "").trim();
    if (!returnedReference || returnedReference !== reference) {
      return res.status(502).json({ error: "PayHero returned a different or missing payment reference." });
    }

    const paymentStatus = String(data.status || "").toUpperCase();
    if (!["QUEUED", "SUCCESS", "FAILED"].includes(paymentStatus)) {
      return res.status(502).json({ error: "PayHero returned an unrecognised payment status." });
    }

    return res.status(200).json({ success: true, status: paymentStatus, reference });
  } catch (error) {
    return res.status(502).json({ error: "Unable to connect to PayHero." });
  }
};
