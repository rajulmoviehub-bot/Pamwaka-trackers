function getPayHeroAuthorization() {
  const username = process.env.PAYHERO_API_USERNAME;
  const password = process.env.PAYHERO_API_PASSWORD;
  const token = process.env.PAYHERO_API_KEY;

  // PayHero accepts a Basic token. Username/password are supported by
  // encoding the API username and password as HTTP Basic credentials.
  if (username && password) {
    return "Basic " + Buffer.from(username + ":" + password).toString("base64");
  }
  if (token) {
    return token.startsWith("Basic ") ? token : "Basic " + token;
  }
  return null;
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (process.env.PAYHERO_ENABLED !== "true") {
    return res.status(503).json({
      error: "Online payments are not enabled yet. Please contact Pamwaka Trackers."
    });
  }

  const authorization = getPayHeroAuthorization();
  const channelId = Number(process.env.PAYHERO_CHANNEL_ID);

  if (!authorization || !Number.isInteger(channelId) || channelId < 1) {
    return res.status(503).json({ error: "Payment configuration is incomplete." });
  }

  const body = req.body || {};
  const amount = Number(body.amount);
  const customerName = String(body.customerName || "").trim().slice(0, 80);
  let phone = String(body.phone || "").replace(/[\\s+()-]/g, "");

  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 150000) {
    return res.status(400).json({ error: "Enter a valid amount in KSh (1–150,000)." });
  }
  if (phone.startsWith("0")) phone = "254" + phone.slice(1);
  if (phone.startsWith("+")) phone = phone.slice(1);
  if (!/^254[17]\\d{8}$/.test(phone)) {
    return res.status(400).json({ error: "Enter a valid Kenyan Safaricom M-Pesa number." });
  }

  const externalReference = "PAMWAKA-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8);

  try {
    const response = await fetch("https://backend.payhero.co.ke/api/v2/payments", {
      method: "POST",
      headers: {
        Authorization: authorization,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        amount,
        phone_number: phone,
        channel_id: channelId,
        provider: "m-pesa",
        external_reference: externalReference,
        customer_name: customerName || "Pamwaka Customer"
      })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success !== true || !data.reference) {
      return res.status(502).json({
        error: data.message || data.error || "PayHero could not start the payment. Please try later."
      });
    }

    return res.status(200).json({
      success: true,
      message: "STK request submitted. Check your phone and enter your M-Pesa PIN.",
      reference: String(data.reference),
      status: String(data.status || "QUEUED").toUpperCase()
    });
  } catch (error) {
    return res.status(502).json({ error: "Unable to connect to PayHero. Please try later." });
  }
};
