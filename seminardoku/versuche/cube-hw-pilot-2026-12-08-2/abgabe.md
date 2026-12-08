# Abgabe cube-hw-pilot-2026-12-08-2

Revision: 39b735887e46

Shake wird bei genMultistateInput-Attribut presentValue === 2 als { action: 'shake' } erkannt; alle anderen Werte (z. B. 0, 93 beim Kippen) liefern keine Aktion.

Nicht jeder physische Shake meldet presentValue 2; manche Versuche zeigen nur 93 oder 0.
