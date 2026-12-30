const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 8080;

app.post('/api/diagnose', (req, res) => {
  const { lang, car, code, baseDesc } = req.body;

  res.json({
    reply: `تقرير التشخيص لسيارة ${car} - ${code}:\n${baseDesc}\nيرجى التحقق من القراءات الحية.`
  });
});

app.listen(PORT, () => console.log(`Server running on port ${PORT}`));