const config = require('./config');
const app = require('./app');

app.listen(config.port, (err) => {
  if (err) throw err;
  console.log(`API running at http://localhost:${config.port}`);
});
