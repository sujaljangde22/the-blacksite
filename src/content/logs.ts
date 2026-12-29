export interface LogEntry { id: string; title: string; from: string; body: string[] }
/** Door code found in log03. */
export const CODES: Record<string, string> = { log03: '4417' };

export const LOGS: LogEntry[] = [
  { id: 'log01', title: 'Ward notes, night', from: 'O. Renn, ward nurse', body: [
    'Lights over bed eleven are flickering again. Slow, about one every four seconds. Maintenance swapped the tubes twice and the fitting once.',
    'Moved Eleven to bed six at midnight so they could sleep. By ten past, bed six was doing it.',
    'I am putting in another ticket. While they are here: the Storage door is on our circuit. When the ward is off I cannot get linen.' ] },
  { id: 'log02', title: 'Trial 40, summary', from: 'Dr. I. Sorn', body: [
    'With power to the wing, Eleven answers questions, eats, sleeps and dreams. With power cut, Eleven lies perfectly still and says it is "quiet now".',
    'Asked what was quiet. Eleven said: "The other one."',
    'Recommend we keep the wing lit. We learn nothing in the dark.' ] },
  { id: 'log03', title: 'Stores: read this one', from: 'Quartermaster', body: [
    'Whoever keeps propping the Cold Store door: stop. The coolant line feeds the reactor and it does not care about your lunch.',
    'Security changed the stair code because of you. It is 4417 now. Do not write it on the wall again.',
    'Also, the crane has started running at night with nobody at the switch. Leave the Loading Bay and the Cold Store both dark when you go. That drops the lock on the night office too, so take your things with you.' ] },
  { id: 'log04', title: 'Ticket 318', from: 'T. Vey, electrical', body: [
    'Fault: lights pulsing, whole bay. Cause: not found. Supply is clean. Breakers are clean. I put a meter on it and the pulse is not coming down the line from the reactor.',
    'It is going up the line, toward it.',
    'Closed as "no fault". I did not know what else to put.' ] },
  { id: 'log05', title: 'Gate log', from: 'K. Abara, security', body: [
    'Orderlies pulled off the ward today and put on my patrol routes. Management calls it "extending care to the corridors".',
    'They do not check passes. They do not look at the staff at all. I walked right in front of one and it went around me.',
    'I asked what they are looking for. I was told I would not need to worry about it.' ] },
  { id: 'log06', title: 'Quarantine order 1', from: 'Site director', body: [
    'Effective now, Orderlies and Porters are quarantine equipment. Their patient is not to leave the site by any route.',
    'The patient will not know. The patient will believe they are being kept in by mistake, and will be very convincing.',
    'If the lights in your section begin to pulse, turn them off and walk away in the dark.' ] },
  { id: 'log07', title: 'To whoever is left', from: 'T. Vey, electrical', body: [
    'It lives in anything with a current through it. We called it the Carrier because it sounds like a radio carrier wave, and because we are not good at names.',
    'So I am taking the current away. Reactor first, then the grid, one feed at a time. It gets smaller with every breaker.',
    'There is a little left on the batteries, and some in Eleven. Do not give it more.' ] },
  { id: 'log08', title: 'Correction to Trial 40', from: 'Dr. I. Sorn', body: [
    'I had it backwards. In the light we were never talking to Eleven. We were talking to the Carrier, and it was learning how to ask for things.',
    'In the dark, the person who said "quiet now" was the patient.',
    'It wants the reactor. It will send someone who does not know they were sent.' ] },
  { id: 'log09', title: 'For Eleven', from: 'O. Renn, ward nurse', body: [
    'This room only opens with the power off. I knew you would find it. You like the dark.',
    'Your name is Mara Teale. You are not a number, and you are not what is in the wires. When it is dark and you feel like yourself, that is because you are.',
    'I stayed after the others went up. Somebody had to feed you. Today they are making me leave. I left a fuse, in case you need light to get out. Use as little as you can.' ] },
  { id: 'log10', title: 'Lift notice', from: 'Site director', body: [
    'The lift runs from the reactor and nothing else. With the reactor down, nobody rides it. That is the point.',
    'If anyone brings it back, the red cover on the lobby panel shuts it down for good. It unlocks once the lift is here, for anyone carrying enough of our logs to know why.',
    'All staff leave by the maintenance ladder behind the shaft. It is ninety metres and it needs no power. Last one out, turn off the light.' ] },
];
