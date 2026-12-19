# Especificación de Seguridad — CanchaMed

## 1. Invariantes de Datos (Master Gate)
1. **Aislamiento por Club con Código de Acceso**: Ningún entrenador puede leer, listar o modificar categorías, jugadoras o documentos de un club sin existir un documento activo `/clubs/{clubId}/members/{uid}`.
2. **Prohibición de Enumeración**: `/clubCodes` y `/clubs` tienen `allow list: if false;`. Nadie puede listar clubes ajenos ni descubrir códigos por listado.
3. **Unión Verificada**: Para crearse como miembro (`role: 'coach'`) de un club, el entrenador debe aportar un `joinCode` exacto que exista en `/clubCodes/{joinCode}` y cuyo `clubId` coincida con el club destino.
4. **Auto-asignación Prohibida**: Un usuario no puede asignarse `role: 'owner'` al unirse a un club existente ni cambiar su rol en una actualización.
5. **Privacidad de PII**: El perfil `/users/{userId}` y `/users/{userId}/clubMemberships` solo son legibles y modificables por el propio dueño (`request.auth.uid == userId`).
6. **Campos Inmutables y Temporales**: `ownerId`, `createdBy`, `clubId`, `playerId`, `clubCode` y `createdAt` no pueden alterarse tras la creación; `createdAt` y `updatedAt` deben coincidir con `request.time`.
7. **Límites Estrictos de Tamaño**: Todos los strings y arrays (`emergencyContacts <= 6`) tienen cotas máximas validadas en reglas. Los documentos médicos adjuntos (`fileData`) se limitan a `<= 850000` caracteres.
8. **Protección de Verificación**: Toda operación requiere usuario autenticado con correo verificado (`request.auth.token.email_verified == true`) o autenticación telefónica verificada (`request.auth.token.phone_number != null`).

## 2. "Dirty Dozen" — 12 Payloads Adversariales
1. **Robo de club sin código**: `CREATE /clubs/clubA/members/attacker` con `joinCode: "FAKE-0000"` → `PERMISSION_DENIED`.
2. **Uso de código de otro club**: `CREATE /clubs/clubA/members/attacker` con `joinCode` perteneciente a `clubB` → `PERMISSION_DENIED`.
3. **Auto-promoción a dueño**: `CREATE /clubs/clubA/members/coach1` con `role: "owner"` cuando `clubA.ownerId != coach1` → `PERMISSION_DENIED`.
4. **Lectura cruzada de fichas médicas**: `GET /clubs/clubA/players/p1` por un entrenador que solo pertenece a `clubB` → `PERMISSION_DENIED`.
5. **Enumeración de códigos**: `LIST /clubCodes` por un entrenador autenticado → `PERMISSION_DENIED`.
6. **Shadow field injection**: `CREATE /clubs/clubA/players/p1` incluyendo campo fantasma `isAdmin: true` → `PERMISSION_DENIED`.
7. **Spoofing de creador**: `CREATE /clubs/clubA/players/p1` con `createdBy: "otroUid"` → `PERMISSION_DENIED`.
8. **Mutación de campo inmutable**: `UPDATE /clubs/clubA/players/p1` cambiando `clubId` o `createdAt` → `PERMISSION_DENIED`.
9. **Value poisoning en alerta médica**: `UPDATE /clubs/clubA/players/p1` con `medicalAlertLevel: "super_ultra"` o string de 100KB → `PERMISSION_DENIED`.
10. **ID poisoning**: `GET /clubs/${"a".repeat(200)}` → `PERMISSION_DENIED`.
11. **PII leak de otro entrenador**: `GET /users/victimUid` por un tercero autenticado → `PERMISSION_DENIED`.
12. **Array overflow de contactos**: `CREATE /clubs/clubA/players/p1` con `emergencyContacts` de 15 elementos → `PERMISSION_DENIED`.
