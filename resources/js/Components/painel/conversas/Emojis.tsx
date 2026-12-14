import { Box, Popover, Typography } from '@mui/material';

const GRUPOS: [string, string][] = [
  ['Mais usados', '😊 😍 🥰 😘 😉 😄 😂 🤩 🤗 😅 🙂 🙈 😢 🤔 👀 😱'],
  ['Gestos', '👍 👏 🙌 🙏 👌 🤝 💪 👋 🫶 ✌️ 🤞 👉'],
  ['Loja', '👗 👚 👖 👕 🧥 👠 👟 👜 👒 🧣 💍 🕶️ 🛍️ 🎁 📦 🚚 🏷️ 💳 💰 📍'],
  ['Corações e festa', '❤️ 🧡 💛 💚 💙 💜 🤎 🖤 🤍 💕 ✨ ⭐ 🔥 🎉 🎊 🌸 🌹 🌻 🎄 ☀️ ❄️ ✅ ⏰ 📸'],
];

export function Emojis({ ancora, fechar, escolher }: { ancora: HTMLElement | null; fechar: () => void; escolher: (emoji: string) => void }) {
  return (
    <Popover open={!!ancora} anchorEl={ancora} onClose={fechar} anchorOrigin={{ vertical: 'top', horizontal: 'center' }} transformOrigin={{ vertical: 'bottom', horizontal: 'center' }} slotProps={{ paper: { role: 'dialog', 'aria-label': 'Emojis', sx: { width: 332, maxWidth: '95vw', maxHeight: 320, p: 1.5, borderRadius: 1.4 } } as object }}>
      {GRUPOS.map(([nome, lista]) => (
        <Box key={nome} sx={{ mb: 1 }}>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>{nome}</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)' }}>
            {lista.split(' ').map(e => <Box key={e} component="button" type="button" aria-label={e} onClick={() => escolher(e)} sx={{ border: 0, bgcolor: 'transparent', fontSize: 22, height: 38, borderRadius: 0.8, cursor: 'pointer', '&:hover, &:focus-visible': { bgcolor: 'marca.bege' } }}>{e}</Box>)}
          </Box>
        </Box>
      ))}
    </Popover>
  );
}
