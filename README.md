# Viking vs Cleo

Starta servern med `Start.bat`, eller öppna konsolpanelen med `Manager.bat`.
Det finns också ett separat [Windows-program för Server Manager](docs/operations/DESKTOP_MANAGER.md)
med serverstyrning, releaseuppdateringar, prestandatest och loggar.
Panelen kan bevaka GitHub Releases, installera uppdateringar med databackup och köra
isolerade prestandatest. Se [Server Manager](docs/operations/SERVER_MANAGER.md)
och [skapa en release](docs/operations/RELEASES.md).

**Viking vs Cleo** är en lagbaserad 2D-arenafighter där Team Viking möter Team Cleo i sex minuter långa matcher. Spelarna röstar fram en arena och samlar poäng genom att besegra motståndarlaget. Laget med flest elimineringar när tiden går ut vinner.

Varje fighter har två närstridsattacker och en egen uppsättning förmågor. Kedja träffar i rätt ordning för att utlösa kraftfulla combo-finishers, och använd arenans plattformar för att jaga, fly eller skaffa ett bättre läge. Besegrade spelare respawnar efter en kort paus, så striden fortsätter under hela rundan.

Powerups dyker upp på arenan och kan återställa hälsa, öka skada eller fart och sätta fiender i brand. Tillsammans med projektiler, sköldar, stuns, knockbacks och andra lagunika förmågor gör de varje fight snabb och oförutsägbar.

Kör hela testsuiten med `npm test` och Node.js-versionen i `.nvmrc`.
Se [testinstruktionerna](docs/development/TEST_SUITE.md) för körmodell,
tidsmätning och miljövariabler.
