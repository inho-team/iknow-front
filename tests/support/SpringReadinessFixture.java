import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.sql.Connection;
import javax.sql.DataSource;
import org.springframework.boot.builder.SpringApplicationBuilder;

class SpringReadinessFixture {
    public static void main(String[] args) throws Exception {
        var token = System.getenv("FIXTURE_WORKFLOW_TOKEN");
        try (var app = new SpringApplicationBuilder(Class.forName("example.ExampleApplication"))
                .run("--server.port=0", "--server.address=127.0.0.1",
                        "--example.workflows.registration=true",
                        "--example.workflows.worker=true", "--example.workflows.interval=200",
                        "--example.workflows.enabled=" + (token != null),
                        "--spring.datasource.hikari.maximum-pool-size=1",
                        "--spring.datasource.hikari.minimum-idle=0");
             var input = new BufferedReader(new InputStreamReader(System.in))) {
            if (token != null) {
                var hash = java.security.MessageDigest.getInstance("SHA-256")
                        .digest(token.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                try (var connection = app.getBean(DataSource.class).getConnection();
                     var insert = connection.prepareStatement(
                             "INSERT INTO workflow_token(token_hash,owner_id,expires_at) VALUES (?,?,?)")) {
                    insert.setString(1, java.util.HexFormat.of().formatHex(hash));
                    insert.setString(2, "fixture");
                    insert.setObject(3, java.time.OffsetDateTime.now().plusMinutes(5));
                    insert.executeUpdate();
                }
            }
            var port = app.getEnvironment().getRequiredProperty("local.server.port");
            System.out.println("FIXTURE origin http://127.0.0.1:" + port);

            // Match the backend's storage readiness test by holding its only database connection.
            Connection held = null;
            try {
                String command;
                while ((command = input.readLine()) != null) {
                    if (command.equals("hold") && held == null) {
                        held = app.getBean(DataSource.class).getConnection();
                        System.out.println("FIXTURE held");
                    } else if (command.equals("release") && held != null) {
                        held.close();
                        held = null;
                        System.out.println("FIXTURE released");
                    } else {
                        throw new IllegalArgumentException("Unexpected fixture command: " + command);
                    }
                }
            } finally {
                if (held != null) held.close();
            }
        }
    }
}
