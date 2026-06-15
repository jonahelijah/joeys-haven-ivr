// ============================================================
//  JOEY'S HAVEN TELEPHONE BANKING — TWILIO IVR SYSTEM
//  
//  HOW TO CHANGE CUSTOMERS:
//  Scroll to the CUSTOMER DATABASE section below.
//  Add, remove, or edit any customer name, PIN, and balances.
//  
//  HOW TO CHANGE THE BANK NAME / WELCOME MESSAGE:
//  Scroll to the CONFIGURATION section below.
// ============================================================

const express = require('express');
const VoiceResponse = require('twilio').twiml.VoiceResponse;
const bodyParser = require('body-parser');

const app = express();
app.use(bodyParser.urlencoded({ extended: false }));


// ============================================================
//  CONFIGURATION — Change bank name and messages here
// ============================================================
const CONFIG = {
  bankName:       "Joey's Haven Bank",
  welcomeMessage: "Welcome to Joey's Haven Telephone Banking.",
  pinPrompt:      "Please enter your 4-digit PIN followed by the hash key.",
  wrongPin:       "Incorrect PIN. Please try again.",
  maxPinAttempts: 3,  // how many wrong tries before hang up
  goodbyeMessage: "Thank you for banking with Joey's Haven. Goodbye!",
  errorMessage:   "We are unable to process your request. Please call back later.",
};


// ============================================================
//  CUSTOMER DATABASE — Add or edit customers here
//
//  FORMAT:
//  'PIN': {
//    name:     'Customer Full Name',
//    account:  'Account number (last 4 digits shown)',
//    checking: 0000.00,   <-- checking balance in dollars
//    savings:  0000.00,   <-- savings balance in dollars
//  },
//
//  TO ADD A NEW CUSTOMER: copy one block and change the values
//  TO REMOVE A CUSTOMER: delete their block
//  TO CHANGE A PIN: change the 4-digit key (e.g. '1234')
// ============================================================
const CUSTOMERS = {
  '1234': {
    name:     'Jonah Ibenna',
    account:  '4521',
    checking: 3280.20,
    savings:  12450.75,
  },
  '5678': {
    name:     'Ursula Ibenna',
    account:  '7834',
    checking: 1540.00,
    savings:  8920.50,
  },
  '9999': {
    name:     'Marlene Carreon',
    account:  '2210',
    checking: 980.35,
    savings:  5100.00,
  },
  '0000': {
    name:     'John Davis',
    account:  '9901',
    checking: 4750.60,
    savings:  22000.00,
  },
  // ---- ADD MORE CUSTOMERS BELOW THIS LINE ----
  // '1111': {
  //   name:     'New Customer Name',
  //   account:  '0000',
  //   checking: 500.00,
  //   savings:  1000.00,
  // },
};


// ============================================================
//  HELPER — Format dollar amounts for voice reading
//  e.g. 3280.20 becomes "3,280 dollars and 20 cents"
// ============================================================
function formatMoney(amount) {
  const dollars = Math.floor(amount);
  const cents   = Math.round((amount - dollars) * 100);
  const dollarStr = dollars.toLocaleString('en-US');
  if (cents === 0) return `${dollarStr} dollars`;
  return `${dollarStr} dollars and ${cents} cents`;
}


// ============================================================
//  ROUTE 1 — Incoming call — play welcome and ask for PIN
// ============================================================
app.post('/voice', (req, res) => {
  const twiml = new VoiceResponse();

  twiml.say({ voice: 'Polly.Joanna' }, CONFIG.welcomeMessage);

  const gather = twiml.gather({
    numDigits:  4,
    action:     '/check-pin',
    method:     'POST',
    finishOnKey: '#',
  });

  gather.say({ voice: 'Polly.Joanna' }, CONFIG.pinPrompt);

  // If no input received, repeat the prompt
  twiml.redirect('/voice');

  res.type('text/xml');
  res.send(twiml.toString());
});


// ============================================================
//  ROUTE 2 — Verify PIN and greet customer
// ============================================================
app.post('/check-pin', (req, res) => {
  const twiml    = new VoiceResponse();
  const enteredPin = req.body.Digits;
  const attempts   = parseInt(req.body.attempts || '0') + 1;
  const customer   = CUSTOMERS[enteredPin];

  if (customer) {
    // PIN is correct — greet and show menu
    twiml.say(
      { voice: 'Polly.Joanna' },
      `Good day, ${customer.name}. Account ending in ${customer.account}.`
    );

    const gather = twiml.gather({
      numDigits: 1,
      action:    `/menu?pin=${enteredPin}`,
      method:    'POST',
    });

    gather.say(
      { voice: 'Polly.Joanna' },
      `For your checking balance, press 1. 
       For your savings balance, press 2. 
       For all balances, press 3. 
       To log out, press 0.`
    );

    twiml.redirect(`/menu-timeout?pin=${enteredPin}`);

  } else {
    // Wrong PIN
    if (attempts >= CONFIG.maxPinAttempts) {
      twiml.say({ voice: 'Polly.Joanna' }, CONFIG.errorMessage);
      twiml.hangup();
    } else {
      const gather = twiml.gather({
        numDigits:   4,
        action:      `/check-pin?attempts=${attempts}`,
        method:      'POST',
        finishOnKey: '#',
      });
      gather.say({ voice: 'Polly.Joanna' }, CONFIG.wrongPin);
      twiml.redirect('/voice');
    }
  }

  res.type('text/xml');
  res.send(twiml.toString());
});


// ============================================================
//  ROUTE 3 — Menu selection — read the requested balance
// ============================================================
app.post('/menu', (req, res) => {
  const twiml    = new VoiceResponse();
  const pin      = req.query.pin;
  const choice   = req.body.Digits;
  const customer = CUSTOMERS[pin];

  if (!customer) {
    twiml.say({ voice: 'Polly.Joanna' }, CONFIG.errorMessage);
    twiml.hangup();
    res.type('text/xml');
    return res.send(twiml.toString());
  }

  if (choice === '1') {
    // Checking balance
    twiml.say(
      { voice: 'Polly.Joanna' },
      `Your checking account balance is ${formatMoney(customer.checking)}.`
    );
  } else if (choice === '2') {
    // Savings balance
    twiml.say(
      { voice: 'Polly.Joanna' },
      `Your savings account balance is ${formatMoney(customer.savings)}.`
    );
  } else if (choice === '3') {
    // All balances
    twiml.say(
      { voice: 'Polly.Joanna' },
      `Your checking account balance is ${formatMoney(customer.checking)}. 
       Your savings account balance is ${formatMoney(customer.savings)}.`
    );
  } else if (choice === '0') {
    // Log out
    twiml.say({ voice: 'Polly.Joanna' }, CONFIG.goodbyeMessage);
    twiml.hangup();
    res.type('text/xml');
    return res.send(twiml.toString());
  } else {
    twiml.say({ voice: 'Polly.Joanna' }, 'Invalid option. Please try again.');
  }

  // After reading balance, go back to menu
  const gather = twiml.gather({
    numDigits: 1,
    action:    `/menu?pin=${pin}`,
    method:    'POST',
  });

  gather.say(
    { voice: 'Polly.Joanna' },
    `Press 1 for checking. Press 2 for savings. Press 3 for all balances. Press 0 to log out.`
  );

  res.type('text/xml');
  res.send(twiml.toString());
});


// ============================================================
//  ROUTE 4 — Menu timeout (no keypress received)
// ============================================================
app.post('/menu-timeout', (req, res) => {
  const twiml = new VoiceResponse();
  const pin   = req.query.pin;

  twiml.say({ voice: 'Polly.Joanna' }, 'We did not receive your input.');

  const gather = twiml.gather({
    numDigits: 1,
    action:    `/menu?pin=${pin}`,
    method:    'POST',
  });

  gather.say(
    { voice: 'Polly.Joanna' },
    `Press 1 for checking. Press 2 for savings. Press 3 for all balances. Press 0 to log out.`
  );

  res.type('text/xml');
  res.send(twiml.toString());
});


// ============================================================
//  START SERVER
// ============================================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Joey's Haven IVR running on port ${PORT}`);
});
