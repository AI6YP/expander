// Minimal self-contained hardware header for WCH CH32V002 / CH32V003 (QingKe V2).
// SPDX-License-Identifier: MIT

#ifndef CH32V00X_H
#define CH32V00X_H

#include <stdint.h>

#if !defined(CH32V002) && !defined(CH32V003)
#define CH32V002 1
#endif

#if defined(CH32V002) && !defined(CH32V00x)
#define CH32V00x 1
#endif

// Internal 24 MHz RC oscillator (no PLL).
#define HSI_VALUE 24000000u
#ifndef SYSCLK_HZ
#define SYSCLK_HZ HSI_VALUE
#endif

#define __I  volatile const
#define __O  volatile
#define __IO volatile

// --- IRQ numbers (QingKe V2 PFIC) --------------------------------------------
typedef enum {
  NonMaskableInt_IRQn = 2,
  EXC_IRQn            = 3,
  SysTick_IRQn        = 12,
  Software_IRQn       = 14,
  WWDG_IRQn           = 16,
  PVD_IRQn            = 17,
  FLASH_IRQn          = 18,
  RCC_IRQn            = 19,
  EXTI7_0_IRQn        = 20,
  AWU_IRQn            = 21,
  DMA1_Channel1_IRQn  = 22,
  DMA1_Channel2_IRQn  = 23,
  DMA1_Channel3_IRQn  = 24,
  DMA1_Channel4_IRQn  = 25,
  DMA1_Channel5_IRQn  = 26,
  DMA1_Channel6_IRQn  = 27,
  DMA1_Channel7_IRQn  = 28,
  ADC_IRQn            = 29,
  I2C1_EV_IRQn        = 30,
  I2C1_ER_IRQn        = 31,
  USART1_IRQn         = 32,
  SPI1_IRQn           = 33,
  TIM1_BRK_IRQn       = 34,
  TIM1_UP_IRQn        = 35,
  TIM1_TRG_COM_IRQn   = 36,
  TIM1_CC_IRQn        = 37,
  TIM2_IRQn           = 38,
} IRQn_Type;

// --- Peripheral register structures ------------------------------------------
typedef struct {
  __IO uint32_t CTLR;
  __IO uint32_t SR;
  __IO uint32_t CNT;
  uint32_t      RESERVED0;
  __IO uint32_t CMP;
  uint32_t      RESERVED1;
} SysTick_Type;

typedef struct {
  __I  uint32_t ISR[8];
  __I  uint32_t IPR[8];
  __IO uint32_t ITHRESDR;
  __IO uint32_t RESERVED;
  __IO uint32_t CFGR;
  __I  uint32_t GISR;
  __IO uint8_t  VTFIDR[4];
  uint8_t       RESERVED0[12];
  __IO uint32_t VTFADDR[4];
  uint8_t       RESERVED1[0x90];
  __O  uint32_t IENR[8];
  uint8_t       RESERVED2[0x60];
  __O  uint32_t IRER[8];
  uint8_t       RESERVED3[0x60];
  __O  uint32_t IPSR[8];
  uint8_t       RESERVED4[0x60];
  __O  uint32_t IPRR[8];
  uint8_t       RESERVED5[0x60];
  __IO uint32_t IACTR[8];
  uint8_t       RESERVED6[0xE0];
  __IO uint8_t  IPRIOR[256];
  uint8_t       RESERVED7[0x810];
  __IO uint32_t SCTLR;
} PFIC_Type;

typedef struct {
  __IO uint32_t ACTLR;
  __IO uint32_t KEYR;
  __IO uint32_t OBKEYR;
  __IO uint32_t STATR;
  __IO uint32_t CTLR;
  __IO uint32_t ADDR;
  __IO uint32_t RESERVED;
  __IO uint32_t OBR;
  __IO uint32_t WPR;
  __IO uint32_t MODEKEYR;
  __IO uint32_t BOOT_MODEKEYR;
} FLASH_TypeDef;

typedef struct {
  __IO uint32_t CTLR;
  __IO uint32_t CFGR0;
  __IO uint32_t INTR;
  __IO uint32_t APB2PRSTR;
  __IO uint32_t APB1PRSTR;
  __IO uint32_t AHBPCENR;
  __IO uint32_t APB2PCENR;
  __IO uint32_t APB1PCENR;
  __IO uint32_t RESERVED0;
  __IO uint32_t RSTSCKR;
} RCC_TypeDef;

typedef struct {
  uint32_t      RESERVED0;
  uint32_t      RESERVED1;
  __IO uint32_t EXTICR;
  __IO uint32_t PCFR1;
} AFIO_TypeDef;

typedef struct {
  __IO uint32_t CFGLR;
  __IO uint32_t CFGHR;
  __I  uint32_t INDR;
  __IO uint32_t OUTDR;
  __IO uint32_t BSHR;
  __IO uint32_t BCR;
  __IO uint32_t LCKR;
} GPIO_TypeDef;

typedef struct {
  __IO uint32_t STATR;
  __IO uint32_t DATAR;
  __IO uint32_t BRR;
  __IO uint32_t CTLR1;
  __IO uint32_t CTLR2;
  __IO uint32_t CTLR3;
  __IO uint32_t GPR;
} USART_TypeDef;

// --- Base addresses & instances ----------------------------------------------
#define PERIPH_BASE       0x40000000u
#define APB2PERIPH_BASE   (PERIPH_BASE + 0x10000u)
#define AHBPERIPH_BASE    (PERIPH_BASE + 0x20000u)
#define CORE_PERIPH_BASE  0xE0000000u

#define AFIO_BASE         (APB2PERIPH_BASE + 0x0000u)
#define GPIOA_BASE        (APB2PERIPH_BASE + 0x0800u)
#define GPIOB_BASE        (APB2PERIPH_BASE + 0x0C00u)
#define GPIOC_BASE        (APB2PERIPH_BASE + 0x1000u)
#define GPIOD_BASE        (APB2PERIPH_BASE + 0x1400u)
#define USART1_BASE       (APB2PERIPH_BASE + 0x3800u)

#define RCC_BASE          (AHBPERIPH_BASE + 0x1000u)
#define FLASH_R_BASE      (AHBPERIPH_BASE + 0x2000u)

#define PFIC_BASE         (CORE_PERIPH_BASE + 0xE000u)
#define SysTick_BASE      (CORE_PERIPH_BASE + 0xF000u)

#define AFIO              ((AFIO_TypeDef *)AFIO_BASE)
#define GPIOA             ((GPIO_TypeDef *)GPIOA_BASE)
#define GPIOB             ((GPIO_TypeDef *)GPIOB_BASE)
#define GPIOC             ((GPIO_TypeDef *)GPIOC_BASE)
#define GPIOD             ((GPIO_TypeDef *)GPIOD_BASE)
#define USART1            ((USART_TypeDef *)USART1_BASE)
#define RCC               ((RCC_TypeDef *)RCC_BASE)
#define FLASH             ((FLASH_TypeDef *)FLASH_R_BASE)
#define PFIC              ((PFIC_Type *)PFIC_BASE)
#define NVIC              PFIC
#define SysTick           ((SysTick_Type *)SysTick_BASE)

// --- Register bit definitions ------------------------------------------------
// FLASH->ACTLR
#define FLASH_ACTLR_LATENCY_0     0x00u
#define FLASH_ACTLR_LATENCY_1     0x01u
#define FLASH_ACTLR_LATENCY_2     0x02u

// RCC->CTLR
#define RCC_HSION                 0x00000001u
#define RCC_HSEON                 0x00010000u
#define RCC_CSSON                 0x00080000u
#define RCC_PLLON                 0x01000000u

// RCC->CFGR0
#define RCC_HPRE_DIV1             0x00000000u
#define RCC_HPRE_DIV2             0x00000010u
#define RCC_HPRE_DIV4             0x00000030u
#define RCC_HPRE_DIV8             0x00000070u
#define RCC_HPRE_DIV16            0x000000B0u
#define RCC_HPRE_DIV64            0x000000D0u
#define RCC_HPRE_DIV128           0x000000E0u
#define RCC_HPRE_DIV256           0x000000F0u

// RCC->INTR
#define RCC_CSSC                  0x00800000u

// RCC->APB2PCENR
#define RCC_APB2Periph_AFIO       0x00000001u
#define RCC_APB2Periph_GPIOA      0x00000004u
#define RCC_APB2Periph_GPIOB      0x00000008u
#define RCC_APB2Periph_GPIOC      0x00000010u
#define RCC_APB2Periph_GPIOD      0x00000020u
#define RCC_APB2Periph_USART1     0x00004000u

// AFIO->PCFR1 USART1 remap
// CH32V002/4/5/6/7: bits [9:6] USART1_RM (remap 2 = 0b0010 -> TX=PD0, RX=PD1)
#define AFIO_PCFR1_USART1_RM      0x000003C0u
#define AFIO_PCFR1_USART1_RM_0    0x00000040u
#define AFIO_PCFR1_USART1_RM_1    0x00000080u
// CH32V003: bit 21 + bit 2 (remap 1 = 0b01 -> TX=PD0, RX=PD1)
#define AFIO_PCFR1_USART1_REMAP   0x00000004u
#define AFIO_PCFR1_USART1_REMAP_1 0x00200000u

// GPIO CFGLR 4-bit per-pin mode nibbles (CH32V002 implements 10MHz=0b01, 50MHz=0b11)
#define GPIO_CFGLR_IN_ANALOG      0x0u
#define GPIO_CFGLR_IN_FLOAT       0x4u
#define GPIO_CFGLR_IN_PUPD        0x8u
#define GPIO_CFGLR_OUT_10Mhz_PP   0x1u
#define GPIO_CFGLR_OUT_10Mhz_OD   0x5u
#define GPIO_CFGLR_OUT_10Mhz_AF_PP 0x9u
#define GPIO_CFGLR_OUT_10Mhz_AF_OD 0xDu

// USART1->STATR
#define USART_STATR_PE            0x0001u
#define USART_STATR_FE            0x0002u
#define USART_STATR_NE            0x0004u
#define USART_STATR_ORE           0x0008u
#define USART_STATR_IDLE          0x0010u
#define USART_STATR_RXNE          0x0020u
#define USART_STATR_TC            0x0040u
#define USART_STATR_TXE           0x0080u

// USART1->CTLR1
#define USART_CTLR1_RE            0x0004u
#define USART_CTLR1_TE            0x0008u
#define USART_CTLR1_IDLEIE        0x0010u
#define USART_CTLR1_RXNEIE        0x0020u
#define USART_CTLR1_TCIE          0x0040u
#define USART_CTLR1_TXEIE         0x0080u
#define USART_CTLR1_UE            0x2000u

// SysTick->CTLR
#define SYSTICK_CTLR_STE          (1u << 0)
#define SYSTICK_CTLR_STIE         (1u << 1)
#define SYSTICK_CTLR_STCLK        (1u << 2)
#define SYSTICK_CTLR_STRE         (1u << 3)

// --- Core & system helpers ---------------------------------------------------
static inline void NVIC_EnableIRQ(IRQn_Type irqn) {
  PFIC->IENR[(uint32_t)irqn >> 5] = 1u << ((uint32_t)irqn & 0x1Fu);
}

static inline void NVIC_DisableIRQ(IRQn_Type irqn) {
  PFIC->IRER[(uint32_t)irqn >> 5] = 1u << ((uint32_t)irqn & 0x1Fu);
}

static inline __attribute__((always_inline)) void __WFI(void) {
  PFIC->SCTLR &= ~(1u << 3); // WFI mode (clear WFE bit)
  __asm volatile("wfi");
}

void SystemInit(void);
void DelaySysTick(uint32_t ticks);

// SysTick runs at HCLK / 8 by default (SYSTICK_CTLR_STE without STCLK).
#define DELAY_MS_TICKS (SYSCLK_HZ / 8000u)
#define DELAY_US_TICKS (SYSCLK_HZ / 8000000u)
#define Delay_Ms(ms)   DelaySysTick((uint32_t)(ms) * DELAY_MS_TICKS)
#define Delay_Us(us)   DelaySysTick((uint32_t)(us) * DELAY_US_TICKS)

#endif // CH32V00X_H
