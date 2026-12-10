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
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const authorization = getPayHeroAuthorization();

  if (!authorization) {
    return res.status(500).json({
      error: "Payment service is not configured."
    });
  }

  const { amount, phone, customerName } = req.body || {};
  const value = Number(amount);

  if (!Number.isInteger(value) || value < 1) {
    return res.status(400).json({
      error: "Enter a valid amount in KSh."
    });
  }

  let msisdn = String(phone || "").replace(/[\\s+()-]/g, "");

  if (msisdn.startsWith("0")) {
    msisdn = "254" + msisdn.slice(1);
  }

  if (!/^254[17]\\d{8}$/.test(msisdn)) {
    return res.status(400).json({
      error: "Enter a valid Kenyan M-Pesa number."
    });
  }

  try {
    const response = await fetch(
      "https://backend.payhero.co.ke/api/v2/payments",
      {
        method: "POST",
        headers: {
          Authorization: authorization,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          amount: value,
          phone_number: msisdn,
          channel_id: 16452,
          provider: "m-pesa",
          external_reference: "PAMWAKA-" + Date.now(),
          customer_name: String(
            customerName || "Pamwaka Customer"
          ).slice(0, 80)
        })
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      return res.status(502).json({
        error: data.message || data.error ||
          "PayHero could not start payment."
      });
    }

    return res.status(200).json({
      success: true,
      message: "STK request submitted. Check your phone.",
      reference: data.reference || null,
      status: data.status || "PENDING"
    });

  } catch (error) {
    return res.status(502).json({
      error: "Unable to connect to PayHero."
    });
  }
};
