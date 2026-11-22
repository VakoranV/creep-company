module.exports = {
  apps: [
    {
      name: "creep-manager",
      script: "src/index.js",
      cwd: __dirname,
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      watch: false,
      max_memory_restart: "512M",
      time: true,
      env: {
        NODE_ENV: "production"
      },
      error_file: "./logs/error.log",
      out_file: "./logs/output.log",
      merge_logs: true,
      restart_delay: 5000,
      max_restarts: 20,
      min_uptime: "10s"
    }
  ]
};
