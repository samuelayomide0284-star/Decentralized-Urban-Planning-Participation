;; Community Token Contract
;; Clarity v2
;; Manages community membership tokens for urban planning governance

;; Error codes
(define-constant ERR-NOT-AUTHORIZED u100)
(define-constant ERR-INSUFFICIENT-BALANCE u101)
(define-constant ERR-INSUFFICIENT-STAKE u102)
(define-constant ERR-MAX-SUPPLY-REACHED u103)
(define-constant ERR-PAUSED u104)
(define-constant ERR-ZERO-ADDRESS u105)
(define-constant ERR-INVALID-AMOUNT u106)
(define-constant ERR-STAKE-LOCKED u107)
(define-constant ERR-INVALID-BATCH u108)

;; Token metadata
(define-constant TOKEN-NAME "Urban Community Token")
(define-constant TOKEN-SYMBOL "UCT")
(define-constant TOKEN-DECIMALS u6)
(define-constant MAX-SUPPLY u1000000000) ;; 1B tokens (decimals separate)

;; Contract state
(define-data-var admin principal tx-sender)
(define-data-var paused bool false)
(define-data-var total-supply uint u0)
(define-data-var minter principal tx-sender)
(define-data-var stake-lock-duration uint u1440) ;; ~1 day in blocks (10 mins/block)

;; Data maps
(define-map balances principal uint)
(define-map staked-balances principal uint)
(define-map stake-lock-times principal uint)

;; Event logging for transparency
(define-data-var last-event-id uint u0)
(define-map events uint { event-type: (string-ascii 32), initiator: principal, amount: uint, recipient: (optional principal), timestamp: uint })

;; Private helper: is-admin
(define-private (is-admin)
  (is-eq tx-sender (var-get admin))
)

;; Private helper: is-minter
(define-private (is-minter)
  (is-eq tx-sender (var-get minter))
)

;; Private helper: ensure not paused
(define-private (ensure-not-paused)
  (asserts! (not (var-get paused)) (err ERR-PAUSED))
)

;; Private helper: log event
(define-private (log-event (event-type (string-ascii 32)) (amount uint) (recipient (optional principal)))
  (let ((event-id (+ (var-get last-event-id) u1)))
    (map-set events event-id { event-type: event-type, initiator: tx-sender, amount: amount, recipient: recipient, timestamp: block-height })
    (var-set last-event-id event-id)
    (ok event-id)
  )
)

;; Transfer admin rights
(define-public (transfer-admin (new-admin principal))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (asserts! (not (is-eq new-admin 'SP000000000000000000002Q6VF78)) (err ERR-ZERO-ADDRESS))
    (var-set admin new-admin)
    (try! (log-event "transfer-admin" u0 (some new-admin)))
    (ok true)
  )
)

;; Transfer minter rights
(define-public (transfer-minter (new-minter principal))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (asserts! (not (is-eq new-minter 'SP000000000000000000002Q6VF78)) (err ERR-ZERO-ADDRESS))
    (var-set minter new-minter)
    (try! (log-event "transfer-minter" u0 (some new-minter)))
    (ok true)
  )
)

;; Pause/unpause contract
(define-public (set-paused (pause bool))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (var-set paused pause)
    (try! (log-event (if pause "pause" "unpause") u0 none))
    (ok pause)
  )
)

;; Set stake lock duration
(define-public (set-stake-lock-duration (duration uint))
  (begin
    (asserts! (is-admin) (err ERR-NOT-AUTHORIZED))
    (asserts! (> duration u0) (err ERR-INVALID-AMOUNT))
    (var-set stake-lock-duration duration)
    (try! (log-event "set-stake-lock" duration none))
    (ok true)
  )
)

;; Mint tokens
(define-public (mint (recipient principal) (amount uint))
  (begin
    (asserts! (is-minter) (err ERR-NOT-AUTHORIZED))
    (asserts! (> amount u0) (err ERR-INVALID-AMOUNT))
    (asserts! (not (is-eq recipient 'SP000000000000000000002Q6VF78)) (err ERR-ZERO-ADDRESS))
    (let ((new-supply (+ (var-get total-supply) amount)))
      (asserts! (<= new-supply MAX-SUPPLY) (err ERR-MAX-SUPPLY-REACHED))
      (map-set balances recipient (+ amount (default-to u0 (map-get? balances recipient))))
      (var-set total-supply new-supply)
      (try! (log-event "mint" amount (some recipient)))
      (ok true)
    )
  )
)

;; Batch mint tokens
(define-public (batch-mint (recipients (list 100 { recipient: principal, amount: uint })))
  (begin
    (asserts! (is-minter) (err ERR-NOT-AUTHORIZED))
    (asserts! (> (len recipients) u0) (err ERR-INVALID-BATCH))
    (fold batch-mint-iter recipients (ok u0))
  )
)

;; Private helper: batch mint iterator
(define-private (batch-mint-iter (entry { recipient: principal, amount: uint }) (acc (response uint uint)))
  (match acc
    prev-count
    (let ((recipient (get recipient entry))
          (amount (get amount entry)))
      (asserts! (> amount u0) (err ERR-INVALID-AMOUNT))
      (asserts! (not (is-eq recipient 'SP000000000000000000002Q6VF78)) (err ERR-ZERO-ADDRESS))
      (let ((new-supply (+ (var-get total-supply) amount)))
        (asserts! (<= new-supply MAX-SUPPLY) (err ERR-MAX-SUPPLY-REACHED))
        (map-set balances recipient (+ amount (default-to u0 (map-get? balances recipient))))
        (var-set total-supply new-supply)
        (try! (log-event "batch-mint" amount (some recipient)))
        (ok (+ prev-count u1))
      )
    )
    err (err err)
  )
)

;; Burn tokens
(define-public (burn (amount uint))
  (begin
    (ensure-not-paused)
    (asserts! (> amount u0) (err ERR-INVALID-AMOUNT))
    (let ((balance (default-to u0 (map-get? balances tx-sender))))
      (asserts! (>= balance amount) (err ERR-INSUFFICIENT-BALANCE))
      (map-set balances tx-sender (- balance amount))
      (var-set total-supply (- (var-get total-supply) amount))
      (try! (log-event "burn" amount none))
      (ok true)
    )
  )
)

;; Transfer tokens
(define-public (transfer (recipient principal) (amount uint))
  (begin
    (ensure-not-paused)
    (asserts! (> amount u0) (err ERR-INVALID-AMOUNT))
    (asserts! (not (is-eq recipient 'SP000000000000000000002Q6VF78)) (err ERR-ZERO-ADDRESS))
    (let ((sender-balance (default-to u0 (map-get? balances tx-sender))))
      (asserts! (>= sender-balance amount) (err ERR-INSUFFICIENT-BALANCE))
      (map-set balances tx-sender (- sender-balance amount))
      (map-set balances recipient (+ amount (default-to u0 (map-get? balances recipient))))
      (try! (log-event "transfer" amount (some recipient)))
      (ok true)
    )
  )
)

;; Stake tokens for governance
(define-public (stake (amount uint))
  (begin
    (ensure-not-paused)
    (asserts! (> amount u0) (err ERR-INVALID-AMOUNT))
    (let ((balance (default-to u0 (map-get? balances tx-sender))))
      (asserts! (>= balance amount) (err ERR-INSUFFICIENT-BALANCE))
      (map-set balances tx-sender (- balance amount))
      (map-set staked-balances tx-sender (+ amount (default-to u0 (map-get? staked-balances tx-sender))))
      (map-set stake-lock-times tx-sender (+ block-height (var-get stake-lock-duration)))
      (try! (log-event "stake" amount none))
      (ok true)
    )
  )
)

;; Unstake tokens
(define-public (unstake (amount uint))
  (begin
    (ensure-not-paused)
    (asserts! (> amount u0) (err ERR-INVALID-AMOUNT))
    (let ((stake-balance (default-to u0 (map-get? staked-balances tx-sender)))
          (lock-time (default-to u0 (map-get? stake-lock-times tx-sender))))
      (asserts! (>= stake-balance amount) (err ERR-INSUFFICIENT-STAKE))
      (asserts! (>= block-height lock-time) (err ERR-STAKE-LOCKED))
      (map-set staked-balances tx-sender (- stake-balance amount))
      (map-set balances tx-sender (+ amount (default-to u0 (map-get? balances tx-sender))))
      (if (is-eq stake-balance amount)
        (map-delete stake-lock-times tx-sender)
        false)
      (try! (log-event "unstake" amount none))
      (ok true)
    )
  )
)

;; Read-only: get balance
(define-read-only (get-balance (account principal))
  (ok (default-to u0 (map-get? balances account)))
)

;; Read-only: get staked balance
(define-read-only (get-staked (account principal))
  (ok (default-to u0 (map-get? staked-balances account)))
)

;; Read-only: get stake lock time
(define-read-only (get-stake-lock-time (account principal))
  (ok (default-to u0 (map-get? stake-lock-times account)))
)

;; Read-only: get total supply
(define-read-only (get-total-supply)
  (ok (var-get total-supply))
)

;; Read-only: get admin
(define-read-only (get-admin)
  (ok (var-get admin))
)

;; Read-only: get minter
(define-read-only (get-minter)
  (ok (var-get minter))
)

;; Read-only: check if paused
(define-read-only (is-paused)
  (ok (var-get paused))
)

;; Read-only: get stake lock duration
(define-read-only (get-stake-lock-duration)
  (ok (var-get stake-lock-duration))
)

;; Read-only: get event by ID
(define-read-only (get-event (event-id uint))
  (ok (default-to { event-type: "", initiator: tx-sender, amount: u0, recipient: none, timestamp: u0 } (map-get? events event-id)))
)