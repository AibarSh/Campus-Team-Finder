const nodemailer = require('nodemailer');

// SMTP_URL works with any provider, e.g. smtps://user:app-password@smtp.gmail.com:465
async function sendMail({ to, subject, text }) {
  if (!process.env.SMTP_URL) {
    // Never print reset links to production logs.
    if (process.env.NODE_ENV === 'production') throw new Error('SMTP_URL is not set');
    console.log(`[mail to ${to}] ${subject}\n${text}`);
    return;
  }
  await nodemailer.createTransport(process.env.SMTP_URL).sendMail({
    from: process.env.MAIL_FROM || 'KBTU Connect <no-reply@kbtu.kz>',
    to,
    subject,
    text,
  });
}

module.exports = { sendMail };
