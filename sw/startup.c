// Startup, interrupt vector table, clock init, and SysTick delay for CH32V002/003.
// SPDX-License-Identifier: MIT

#include "ch32v00x.h"

int main(void) __attribute__((used));

void DefaultIRQHandler(void) __attribute__((naked, section(".text.vector_handler"), used));
void DefaultIRQHandler(void) {
  __asm volatile("1: j 1b");
}

#define WEAK_IRQ(name) \
  void name(void) __attribute__((weak, alias("DefaultIRQHandler"), used))

WEAK_IRQ(NMI_Handler);
WEAK_IRQ(HardFault_Handler);
WEAK_IRQ(SysTick_Handler);
WEAK_IRQ(SW_Handler);
WEAK_IRQ(WWDG_IRQHandler);
WEAK_IRQ(PVD_IRQHandler);
WEAK_IRQ(FLASH_IRQHandler);
WEAK_IRQ(RCC_IRQHandler);
WEAK_IRQ(EXTI7_0_IRQHandler);
WEAK_IRQ(AWU_IRQHandler);
WEAK_IRQ(DMA1_Channel1_IRQHandler);
WEAK_IRQ(DMA1_Channel2_IRQHandler);
WEAK_IRQ(DMA1_Channel3_IRQHandler);
WEAK_IRQ(DMA1_Channel4_IRQHandler);
WEAK_IRQ(DMA1_Channel5_IRQHandler);
WEAK_IRQ(DMA1_Channel6_IRQHandler);
WEAK_IRQ(DMA1_Channel7_IRQHandler);
WEAK_IRQ(ADC1_IRQHandler);
WEAK_IRQ(I2C1_EV_IRQHandler);
WEAK_IRQ(I2C1_ER_IRQHandler);
WEAK_IRQ(USART1_IRQHandler);
WEAK_IRQ(SPI1_IRQHandler);
WEAK_IRQ(TIM1_BRK_IRQHandler);
WEAK_IRQ(TIM1_UP_IRQHandler);
WEAK_IRQ(TIM1_TRG_COM_IRQHandler);
WEAK_IRQ(TIM1_CC_IRQHandler);
WEAK_IRQ(TIM2_IRQHandler);
WEAK_IRQ(USART2_IRQHandler);
WEAK_IRQ(OPCM_IRQHandler);

void InterruptVector(void) __attribute__((naked, section(".init"), used));
void InterruptVector(void) {
  __asm volatile(
    ".align 2\n"
    ".option push\n"
    ".option norvc\n"
    "  j handle_reset\n"              /*  0: Reset */
    "  .word 0\n"
    "  .word NMI_Handler\n"           /*  2: NMI */
    "  .word HardFault_Handler\n"     /*  3: Hard Fault */
    "  .word 0\n"
    "  .word 0\n"
    "  .word 0\n"
    "  .word 0\n"
    "  .word 0\n"
    "  .word 0\n"
    "  .word 0\n"
    "  .word 0\n"
    "  .word SysTick_Handler\n"       /* 12: SysTick */
    "  .word 0\n"
    "  .word SW_Handler\n"            /* 14: Software */
    "  .word 0\n"
    "  .word WWDG_IRQHandler\n"       /* 16: Window Watchdog */
    "  .word PVD_IRQHandler\n"        /* 17: PVD */
    "  .word FLASH_IRQHandler\n"      /* 18: Flash */
    "  .word RCC_IRQHandler\n"        /* 19: RCC */
    "  .word EXTI7_0_IRQHandler\n"    /* 20: EXTI 7..0 */
    "  .word AWU_IRQHandler\n"        /* 21: AWU */
    "  .word DMA1_Channel1_IRQHandler\n"
    "  .word DMA1_Channel2_IRQHandler\n"
    "  .word DMA1_Channel3_IRQHandler\n"
    "  .word DMA1_Channel4_IRQHandler\n"
    "  .word DMA1_Channel5_IRQHandler\n"
    "  .word DMA1_Channel6_IRQHandler\n"
    "  .word DMA1_Channel7_IRQHandler\n"
    "  .word ADC1_IRQHandler\n"       /* 29: ADC */
    "  .word I2C1_EV_IRQHandler\n"    /* 30: I2C1 Event */
    "  .word I2C1_ER_IRQHandler\n"    /* 31: I2C1 Error */
    "  .word USART1_IRQHandler\n"     /* 32: USART1 */
    "  .word SPI1_IRQHandler\n"       /* 33: SPI1 */
    "  .word TIM1_BRK_IRQHandler\n"   /* 34: TIM1 Break */
    "  .word TIM1_UP_IRQHandler\n"    /* 35: TIM1 Update */
    "  .word TIM1_TRG_COM_IRQHandler\n"
    "  .word TIM1_CC_IRQHandler\n"
    "  .word TIM2_IRQHandler\n"       /* 38: TIM2 */
    "  .word USART2_IRQHandler\n"     /* 39: USART2 (CH32V005/6/7) */
    "  .word OPCM_IRQHandler\n"       /* 40: OPCM   (CH32V005/6/7) */
    ".option pop\n"
  );
}

void handle_reset(void) __attribute__((naked, section(".text.handle_reset"), used));
void handle_reset(void) {
  __asm volatile(
    ".option push\n"
    ".option norelax\n"
    "  la gp, __global_pointer$\n"
    ".option pop\n"
    "  la sp, _eusrstack\n"
#if __GNUC__ > 10
    ".option arch, +zicsr\n"
#endif
    /* MPP=M (0x1800) | MPIE=1 (0x80): mret enables global IRQs entering main(). */
    "  li a0, 0x1880\n"
    "  csrw mstatus, a0\n"
    /* Vectored absolute table mode (mtvec[1:0] = 0b11). */
    "  la a3, InterruptVector\n"
    "  ori a3, a3, 3\n"
    "  csrw mtvec, a3\n"

    /* Zero .bss */
    "  la a0, _sbss\n"
    "  la a1, _ebss\n"
    "  bgeu a0, a1, 2f\n"
    "1:\n"
    "  sw zero, 0(a0)\n"
    "  addi a0, a0, 4\n"
    "  bltu a0, a1, 1b\n"
    "2:\n"

    /* Copy .data from FLASH to RAM */
    "  la a0, _data_lma\n"
    "  la a1, _data_vma\n"
    "  la a2, _edata\n"
    "  bgeu a1, a2, 4f\n"
    "3:\n"
    "  lw a3, 0(a0)\n"
    "  sw a3, 0(a1)\n"
    "  addi a0, a0, 4\n"
    "  addi a1, a1, 4\n"
    "  bltu a1, a2, 3b\n"
    "4:\n"
    ::: "a0", "a1", "a2", "a3", "memory"
  );

  // Start SysTick free-running at HCLK / 8.
  SysTick->CTLR = SYSTICK_CTLR_STE;

  __asm volatile(
#if __GNUC__ > 10
    ".option arch, +zicsr\n"
#endif
    "  csrw mepc, %[main]\n"
    "  mret\n"
    :
    : [main] "r"(main)
  );
}

void SystemInit(void) {
#if defined(CH32V00x)
  // CH32V002 TRM: 1 wait-state required above 15 MHz, 2 above 25 MHz.
  #if SYSCLK_HZ > 25000000u
    FLASH->ACTLR = FLASH_ACTLR_LATENCY_2;
  #elif SYSCLK_HZ > 15000000u
    FLASH->ACTLR = FLASH_ACTLR_LATENCY_1;
  #else
    FLASH->ACTLR = FLASH_ACTLR_LATENCY_0;
  #endif
#else
  // CH32V003 TRM: 1 wait-state required above 25 MHz.
  #if SYSCLK_HZ > 25000000u
    FLASH->ACTLR = FLASH_ACTLR_LATENCY_1;
  #else
    FLASH->ACTLR = FLASH_ACTLR_LATENCY_0;
  #endif
#endif

  RCC->CFGR0 = RCC_HPRE_DIV1; // HCLK = SYSCLK = 24 MHz HSI
  // Keep factory/reset HSITRIM[4:0] (bits 7:3); enable HSI, disable PLL & HSE.
  RCC->CTLR = (RCC->CTLR & ~(RCC_PLLON | RCC_HSEON | RCC_CSSON)) | RCC_HSION;
  RCC->INTR = 0x009F0000u;    // Clear clock-ready / CSS interrupt flags
}

void DelaySysTick(uint32_t ticks) {
  uint32_t targend = SysTick->CNT + ticks;
  while (((int32_t)(SysTick->CNT - targend)) < 0) {}
}
