import { ArcadeLab } from "../../../components/ArcadeLab";
import { pageMetadata } from "../../../lib/social";
import "../arcade.css";
export const metadata = pageMetadata("snake");
export default function Page() {
  return (
    <ArcadeLab
      gameId="snake"
      title="Herb plays Snake"
      description="Four directions, one cell per move. The game computes what each direction would do; Herb picks one and chases the apple."
    />
  );
}
