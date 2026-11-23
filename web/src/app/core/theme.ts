import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

/**
 * PrimeNG theme for Ticket Workload: Aura with the same brand tokens as src/styles.css
 * (indigo primary, slate surfaces, 10px corners), so PrimeNG components and our own CSS look like one system.
 */
export const TicketWorkloadPreset = definePreset(Aura, {
  primitive: {
    borderRadius: { none: '0', xs: '4px', sm: '6px', md: '10px', lg: '14px', xl: '18px' },
  },
  semantic: {
    primary: {
      50: '{indigo.50}',
      100: '{indigo.100}',
      200: '{indigo.200}',
      300: '{indigo.300}',
      400: '{indigo.400}',
      500: '{indigo.500}',
      600: '{indigo.600}',
      700: '{indigo.700}',
      800: '{indigo.800}',
      900: '{indigo.900}',
      950: '{indigo.950}',
    },
    colorScheme: {
      light: {
        primary: { color: '{indigo.600}', contrastColor: '#ffffff', hoverColor: '{indigo.700}', activeColor: '{indigo.800}' },
        surface: {
          0: '#ffffff',
          50: '{slate.50}',
          100: '{slate.100}',
          200: '{slate.200}',
          300: '{slate.300}',
          400: '{slate.400}',
          500: '{slate.500}',
          600: '{slate.600}',
          700: '{slate.700}',
          800: '{slate.800}',
          900: '{slate.900}',
          950: '{slate.950}',
        },
      },
    },
    formField: { paddingX: '0.75rem', paddingY: '0.5rem', borderRadius: '{border.radius.md}' },
  },
});
