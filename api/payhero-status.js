function getPayHeroAuthorization() {
  const username = process.env.PAYHERO_API_USERNAME;
  const password = process.env.PAYHERO_API_PASSWORD;
  const token = process.env.PAYHERO_API_KEY;

  if (username && password) {
    return "Basic " + Buffer.from(username + ":" + password).toString("base64");
  }

  if (token) {
    return token.startsWith("Basic ") ? token : "Basic " + token;
  }

  return null;
}

module.exports = async (req, res) => {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const authorization = getPayHeroAuthorization();
  const reference = String(req.query.reference || "").trim();

  if (!authorization) {
    return res.status(500).json({
      error: "Payment service is not configured."
    });
  }

  if (!reference || reference.length > 100) {
    return res.status(400).json({
      error: "Valid payment reference required."
    });
  }

  try {
    const response = await fetch(
      "https://backend.payhero.co.ke/api/v2/transaction-status?reference=" +
      encodeURIComponent(reference),
      {
        headers: {
          Authorization: authorization
        }
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return res.status(502).json({
        error: "Unable to verify payment status."
      });
    }

    return res.status(200).json({
      status: data.status || "UNKNOWN",
      amount: data.amount || null,
      reference: data.reference || reference
    });

  } catch (error) {
    return res.status(502).json({
      error: "Could not connect to PayHero."
    });
  }
};
