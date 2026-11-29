// PD1 is SWIO or UART RX
// PD0 is UART TX
// RF discipline (chip lives inside sensitive RF): 1.5 MHz / no PLL, sleep in __WFI
// and wake only on RXNE, 2 MHz output slew, drive only pins that actually change.

#include "ch32v00x.h"
#include <stdint.h>

// Set to 1 to cycle all 16 segment outputs (2 x 7+dot) for hardware check;
// set to 0 for normal UART -> 16-bit GPIO expander operation.
#ifndef TEST_MODE
#define TEST_MODE 1
#endif

// --- wire protocol (daisy-chained UART) --------------------------------------
// Chain: [Host TX] -> [RX (board 1) TX] -> [RX (board 2) TX] -> ...
// Frame: 0xAA | len | b0 | b1 | [b2 | b3 | ...]
//   len = payload byte count (2 * number of boards, >= 2).
//   This board consumes b0, b1 (direct port-aligned mapping):
//     b0[7:0] -> PC7..PC0  (GPIOC mask 0xFF, shift 0)
//     b1[7:2] -> PD7..PD2  (GPIOD mask 0xFC, shift 0)
//     b1[1:0] -> PA2..PA1  (GPIOA mask 0x06, shift +1)
//   If len > 2, forwards `0xAA | (len - 2) | b2 ... b_{len-1}` on TX (PD0).
//   Last board (len == 2) keeps TX silent. IDLE line resets parser for resync.
#define FRAME_SYNC 0xAA
#define BAUD 4800

static uint32_t out_shadow; // last applied packed state (bit i = pin state)

// Drive only the ports whose bits changed since last apply (atomic BSHR writes).
static void apply_outputs(uint32_t packed) {
  uint32_t diff = packed ^ out_shadow;
  if (!diff) return;

  if (diff & 0x00FFu) {
    uint32_t c = packed & 0xFFu;
    GPIOC->BSHR = c | ((~c & 0xFFu) << 16);
  }
  if (diff & 0xFC00u) {
    uint32_t d = (packed >> 8) & 0xFCu;
    GPIOD->BSHR = d | ((~d & 0xFCu) << 16);
  }
  if (diff & 0x0300u) {
    uint32_t a = ((packed >> 8) & 0x03u) << 1;
    GPIOA->BSHR = a | ((~a & 0x06u) << 16);
  }
  out_shadow = packed;
}

#if !TEST_MODE
// --- daisy-chain receiver + passthrough TX (RXNE / IDLE / TXE interrupt) -----
static volatile uint32_t rx_pending; // newest decoded 16-bit packed state
static volatile uint8_t  rx_ready;   // set when b0, b1 for this board arrived

static uint8_t tx_buf[16];
static uint8_t tx_head, tx_tail;

static inline void tx_push(uint8_t b) {
  tx_buf[tx_head++ & 15u] = b;
  USART1->CTLR1 |= USART_CTLR1_TXEIE;
}

void USART1_IRQHandler(void) __attribute__((interrupt));
void USART1_IRQHandler(void) {
  static uint8_t st, rem, b0;
  uint32_t sr = USART1->STATR;

  if (sr & USART_STATR_RXNE) {
    uint8_t d = (uint8_t)USART1->DATAR;
    switch (st) {
      case 0: // wait for sync byte
        if (d == FRAME_SYNC) st = 1;
        break;
      case 1: // remaining payload byte count (must be >= 2)
        if (d >= 2) {
          rem = d - 2;
          if (rem > 0) {
            tx_push(FRAME_SYNC);
            tx_push(rem);
          }
          st = 2;
        } else {
          st = 0;
        }
        break;
      case 2: // b0 for this board
        b0 = d;
        st = 3;
        break;
      case 3: // b1 for this board
        rx_pending = (uint32_t)b0 | ((uint32_t)d << 8);
        rx_ready = 1;
        st = (rem > 0) ? 4 : 0;
        break;
      case 4: // forward remaining payload bytes to next board
        tx_push(d);
        if (--rem == 0) st = 0;
        break;
      default:
        st = 0;
        break;
    }
  } else if (sr & (USART_STATR_IDLE | USART_STATR_ORE)) {
    // Reading STATR then DATAR clears IDLE and ORE flags.
    (void)USART1->DATAR;
    st = 0;
    rem = 0;
  }

  if ((sr & USART_STATR_TXE) && (USART1->CTLR1 & USART_CTLR1_TXEIE)) {
    if (tx_tail != tx_head) {
      USART1->DATAR = tx_buf[tx_tail++ & 15u];
    } else {
      USART1->CTLR1 &= ~USART_CTLR1_TXEIE;
    }
  }
}
#endif

// --- setup -------------------------------------------------------------------
static void gpio_init(void) {
  RCC->APB2PCENR |= RCC_APB2Periph_AFIO | RCC_APB2Periph_GPIOA
                  | RCC_APB2Periph_GPIOC | RCC_APB2Periph_GPIOD;

  // 16 panel outputs: push-pull 10 MHz, start high (common-anode: 1 = LED off).
  // Note: CH32V002 does not implement MODE=0b10 (2 MHz); use 0b01 (10 MHz).
  // PC0..PC7 (all 8 pins)
  GPIOC->BSHR = 0xFFu;
  GPIOC->CFGLR = 0x11111111u;
  // PD2..PD7 (preserve PD0, PD1 config)
  GPIOD->BSHR = 0xFCu;
  GPIOD->CFGLR = (GPIOD->CFGLR & 0x000000FFu) | 0x11111100u;
  // PA1, PA2 (preserve other PA pins)
  GPIOA->BSHR = 0x06u;
  GPIOA->CFGLR = (GPIOA->CFGLR & ~0x00000FF0u) | 0x00000110u;

  out_shadow = 0xFFFFu;

#if !TEST_MODE
  // PD0 = USART1 TX (chain out): 10 MHz AF push-pull (0x9).
  // PD1 = USART1 RX (chain in): input with pull-up (0x8, ODR1=1) so idle reads high.
  GPIOD->BSHR = 1u << 1;
  GPIOD->CFGLR = (GPIOD->CFGLR & ~0x000000FFu)
               | (GPIO_CFGLR_IN_PUPD << 4) | GPIO_CFGLR_OUT_10Mhz_AF_PP;
#endif
}

#if !TEST_MODE
static void usart_rx_init(void) {
  // AFIO clock is already enabled in gpio_init(); add the USART1 clock.
  RCC->APB2PCENR |= RCC_APB2Periph_USART1;

#ifdef CH32V00x
  // CH32V002/4/5/6/7: USART1 remap = 2 (USART1_TX_2=PD0, USART1_RX_2=PD1).
  AFIO->PCFR1 = (AFIO->PCFR1 & ~AFIO_PCFR1_USART1_RM) | AFIO_PCFR1_USART1_RM_1;
#else
  // CH32V003: USART1 remap = 01 -> RX on PD1, TX on PD0.
  AFIO->PCFR1 = (AFIO->PCFR1 & ~AFIO_PCFR1_USART1_REMAP_1) | AFIO_PCFR1_USART1_REMAP;
#endif

  // 8N1, BRR = Fclk/baud (= 312 @ 1.5 MHz/4800 -> 4808 baud, +0.16%).
  USART1->BRR = (SYSCLK_HZ / 16) / BAUD;
  USART1->CTLR1 = USART_CTLR1_TE | USART_CTLR1_RE
                | USART_CTLR1_RXNEIE | USART_CTLR1_IDLEIE | USART_CTLR1_UE;

  NVIC_EnableIRQ(USART1_IRQn);
}
#endif

int main(void) {
  SystemInit();

#if !TEST_MODE
  RCC->CFGR0 = RCC_HPRE_DIV16; // HCLK = SYSCLK/16 = 1.5 MHz
#endif
  // Clear PLL/HSE but KEEP the HSITRIM field: writing bare RCC_HSION (0x01) zeroes
  // HSITRIM (default 16, ~0.34%/step) -> ~5% HSI detune -> UART framing fails.
  RCC->CTLR &= ~(RCC_PLLON | RCC_HSEON);

  gpio_init();

#if TEST_MODE
  // Common-anode segment test for 2 x (7+dot) indicators (0 = LED ON, 1 = LED OFF):
  // Walk single segment ON at a time across all 16 outputs (b0[0..7], then b1[0..7]).
  for (;;) {
    for (uint8_t i = 0; i < 16; i++) {
      apply_outputs(~(1u << i) & 0xFFFFu);
      Delay_Ms(250);
    }
  }
#else
  usart_rx_init();

  for (;;) {
    __WFI(); // sleep; wake on RXNE interrupt
    if (rx_ready) {
      rx_ready = 0;
      apply_outputs(rx_pending);
    }
  }
#endif
}
