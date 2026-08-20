# ArenaHub — Landing Page

Landing page do produto **ArenaHub**, da **MK Sistemas**.

## Como rodar

```bash
npm install
npm run dev
```

Acesse: http://localhost:5173

## Onde editar o conteúdo

Todo o conteúdo textual e os links da página ficam centralizados em `src/content.ts`:

| Campo | O que é |
|---|---|
| `LINKS.whatsapp` | Link do WhatsApp com mensagem pré-preenchida (`https://wa.me/55...?text=...`) |
| `LINKS.contact` | E-mail de contato |
| `LINKS.instagram` | Handle do Instagram da empresa |
| `SOCIAL_PROOF` | Números de prova social exibidos na seção de destaque |
| `PROBLEMS` | Dores do público-alvo exibidas na seção "Hoje" |
| `HOW_IT_WORKS` | Passos do funcionamento do produto |
| `FEATURES` | Funcionalidades listadas na seção de recursos |
| `BENEFITS` | Benefícios com estatísticas de resultado |
| `TESTIMONIALS` | Depoimentos de clientes |
| `FAQ_ITEMS` | Perguntas frequentes |

## Como substituir as logos

### Logo da MK Sistemas

O componente `src/components/Logo.tsx` usa o monograma "MK" como placeholder.

Para trocar pela logo definitiva:
1. Coloque o SVG em `public/logo-mk.svg`
2. Edite `src/components/Logo.tsx` substituindo o conteúdo pelo `<img src="/logo-mk.svg" ... />`

### Lockup do ArenaHub

O componente `src/components/ProductLockup.tsx` usa tipografia como placeholder.

Para trocar pelo lockup definitivo:
1. Coloque o SVG em `public/lockup-arenahub.svg`
2. Edite `src/components/ProductLockup.tsx` substituindo pelo `<img>`

## Stack

- React 19 + Vite + TypeScript
- Tailwind CSS v4 (`@tailwindcss/vite`)
- Framer Motion
- lucide-react
