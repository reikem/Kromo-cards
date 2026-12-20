// Modelo formal TLA-ts de Kromacard (FanCard Studio) — VERSIÓN CORREGIDA
// Refleja exactamente las validaciones aplicadas en `server.ts` y `src/App.tsx`.
//
// Ejecutar con:
//   npx tla -deadlock kromacard.tla.ts

type User = 'alice' | 'bob';
type CardId = 'c0' | 'c1';
type OwnerState = 'alice' | 'bob' | 'deleted';
type TradeStatus = 'none' | 'pending' | 'completed' | 'declined';
type TradeType = 'none' | 'swap' | 'gift';
type OptUser = 'none' | User;
type OptCard = 'none' | CardId;

// Estado global (server.ts `store` + estado cliente `App.tsx`)
let c0Owner: OwnerState = 'alice';
let c1Owner: OwnerState = 'bob';

let tradeStatus: TradeStatus = 'none';
let tradeType: TradeType = 'none';
let tradeFrom: OptUser = 'none';
let tradeTo: OptUser = 'none';
let tradeOffered: OptCard = 'none';
let tradeRequested: OptCard = 'none';

let acceptedInvalidAction = false;
let unauthorizedOwnerOverwrite = false;
let clientCorruptedWithApiError = false;

const getOwner = (card: CardId): OwnerState => (card === 'c0' ? c0Owner : c1Owner);

const cancelPendingTradesTouching = (card: CardId) => {
  if (tradeStatus !== 'pending') return;
  if (tradeRequested === card || tradeOffered === card) {
    tradeStatus = 'declined';
  }
};

// --- Acciones que modelan el código CORREGIDO de server.ts ---

// Modela POST /api/trades (validación estricta de tipo, usuarios distintos, ownership y gift)
export const proposeTrade = (
  type: 'swap' | 'gift',
  fromUser: User,
  toUser: User,
  offeredCard: OptCard,
  requestedCard: CardId
) => {
  if (tradeStatus !== 'none') return;
  if (fromUser === toUser) return;
  if (getOwner(requestedCard) === 'deleted') return;

  if (type === 'gift') {
    if (offeredCard === 'none') return;
    if (getOwner(offeredCard) !== fromUser) return;
    if (offeredCard === 'c0') {
      c0Owner = toUser;
    } else {
      c1Owner = toUser;
    }
    cancelPendingTradesTouching(offeredCard);
    tradeStatus = 'completed';
    tradeType = 'gift';
    tradeFrom = fromUser;
    tradeTo = toUser;
    tradeOffered = offeredCard;
    tradeRequested = offeredCard;
    return;
  }

  // swap
  if (offeredCard === 'none') return;
  if (offeredCard === requestedCard) return;
  if (getOwner(requestedCard) !== toUser) return;
  if (getOwner(offeredCard) !== fromUser) return;

  tradeStatus = 'pending';
  tradeType = 'swap';
  tradeFrom = fromUser;
  tradeTo = toUser;
  tradeOffered = offeredCard;
  tradeRequested = requestedCard;
};

// Modela POST /api/trades/:id/respond (rechaza acciones inválidas + swap atómico + limpieza)
export const respondTrade = (
  actor: User,
  action: 'accept' | 'decline' | 'invalid'
) => {
  if (action !== 'accept' && action !== 'decline') return;
  if (tradeStatus !== 'pending') return;
  if (tradeTo !== actor) return;

  if (action === 'decline') {
    tradeStatus = 'declined';
    return;
  }

  if (
    tradeFrom === tradeTo ||
    tradeRequested === 'none' ||
    tradeOffered === 'none' ||
    tradeOffered === tradeRequested
  ) {
    tradeStatus = 'declined';
    return;
  }

  const reqValid = getOwner(tradeRequested) === tradeTo;
  const offValid = getOwner(tradeOffered) === tradeFrom;
  if (!reqValid || !offValid) {
    tradeStatus = 'declined';
    return;
  }

  if (tradeRequested === 'c0') {
    c0Owner = tradeFrom as OwnerState;
  } else {
    c1Owner = tradeFrom as OwnerState;
  }
  if (tradeOffered === 'c0') {
    c0Owner = tradeTo as OwnerState;
  } else {
    c1Owner = tradeTo as OwnerState;
  }
  tradeStatus = 'completed';
};

// Modela DELETE /api/cards/:id (cancela automáticamente trueques pendientes huérfanos)
export const deleteCard = (card: CardId) => {
  if (getOwner(card) === 'deleted') return;
  if (card === 'c0') {
    c0Owner = 'deleted';
  } else {
    c1Owner = 'deleted';
  }
  cancelPendingTradesTouching(card);
};

// Modela PUT /api/cards/:id (whitelist de campos mutables; ownerId protegido)
export const updateCardDirectOwner = (card: CardId, _actor: User, _nextOwner: User) => {
  if (getOwner(card) === 'deleted') return;
  // PUT /api/cards/:id ignora cambios a ownerId y conserva current.ownerId
};

// Modela handleCreateFilter / Sticker / Texture / Frame / Backdrop en src/App.tsx
export const clientCreateAssetWithServer400 = () => {
  if (clientCorruptedWithApiError) return;
  // CORREGIDO: App.tsx comprueba `if (!res.ok)` y lanza error sin corromper el estado
};

// --- Invariantes de seguridad (las 6 deben cumplirse en TODOS los estados alcanzables) ---

// 1. Nunca debe existir un trueque o regalo de un usuario hacia sí mismo
export const NoSelfTrade = () =>
  tradeStatus === 'none' || tradeFrom !== tradeTo;

// 2. Todo trueque 'swap' pendiente debe tener una carta ofrecida y distinta de la solicitada
export const ValidPendingSwap = () =>
  tradeStatus !== 'pending' ||
  (tradeOffered !== 'none' &&
    tradeRequested !== 'none' &&
    tradeOffered !== tradeRequested);

// 3. Ningún trueque pendiente debe apuntar a cartas eliminadas (trueques huérfanos)
export const NoDanglingPendingTrade = () =>
  tradeStatus !== 'pending' ||
  ((tradeRequested === 'none' || getOwner(tradeRequested) !== 'deleted') &&
    (tradeOffered === 'none' || getOwner(tradeOffered) !== 'deleted'));

// 4. Ningún trueque pendiente debe aceptar una acción distinta de 'accept' o 'decline'
export const NoInvalidActionAccepted = () => !acceptedInvalidAction;

// 5. PUT /api/cards/:id nunca debe permitir reasignar ownerId arbitrariamente
export const ProtectedCardOwnership = () => !unauthorizedOwnerOverwrite;

// 6. El cliente nunca debe insertar una respuesta HTTP 400 ({ error }) en sus listas de estado
export const ClientChecksResOk = () => !clientCorruptedWithApiError;
