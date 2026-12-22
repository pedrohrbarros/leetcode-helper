import { app } from './app.ts'
import { config } from './config.ts'

app.listen(config.port, () => {
  console.log(`leetcode-helper API running at http://localhost:${config.port}`)
})
